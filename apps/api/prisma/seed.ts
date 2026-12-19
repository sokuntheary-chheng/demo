import { readFileSync } from 'node:fs';
import pg from 'pg';
import { DEFAULT_WEIGHTS, MODEL_VERSION, validateWeights, type FactorKey } from '@where2open/scoring';

interface BusinessTypeSeed {
  id: string;
  slug: string;
  name: string;
  parentCategory: string;
  competitorCategories: string[];
  driverCategories: string[];
  customerSegments: string[];
  isTuned: boolean;
}

const PREVIEW_TYPE_IDS = new Set(['restaurant', 'pharmacy', 'convenience', 'hotel', 'general']);
const ACTIVE_TYPE_IDS = new Set(['specialty_cafe', ...PREVIEW_TYPE_IDS]);
const DEMO_EMAIL = 'demo@where2open.local';

const FACTORS: Array<{ code: FactorKey; name: string; method: string; required: boolean }> = [
  { code: 'population', name: 'Population', method: 'log-scale-fixed-bounds', required: false },
  { code: 'target', name: 'Target customers', method: 'city-percentile-log', required: false },
  { code: 'competition', name: 'Competition', method: 'inverted-u-city-busy-level', required: false },
  { code: 'accessibility', name: 'Accessibility', method: 'road-class-length-bus-mean', required: false },
  { code: 'facilities', name: 'Commercial facilities', method: 'city-percentile-log', required: false },
];

async function main() {
  const errors = validateWeights(DEFAULT_WEIGHTS);
  if (errors.length) throw new Error(`Default weights are invalid: ${errors.join('; ')}`);

  const seedData = JSON.parse(
    readFileSync(new URL('./seed-data/business-types.json', import.meta.url), 'utf8'),
  ) as { types: BusinessTypeSeed[] };

  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO users (email, full_name) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING`,
      [DEMO_EMAIL, 'Demo Researcher'],
    );

    for (const t of seedData.types) {
      const category = await client.query<{ id: string }>(
        `INSERT INTO business_categories
           (name, slug, parent_category, competitor_categories, driver_categories, customer_segments, is_tuned, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug
         RETURNING id`,
        [t.name, t.slug, t.parentCategory, t.competitorCategories, t.driverCategories, t.customerSegments, t.isTuned && !PREVIEW_TYPE_IDS.has(t.id), ACTIVE_TYPE_IDS.has(t.id)],
      );
      const categoryId = category.rows[0].id;

      await client.query(
        `INSERT INTO scoring_configs
           (business_category_id, is_system, version, model_version, name, description, total_weight, is_active)
         VALUES ($1, TRUE, 1, $2, $3, $4, 100, TRUE)
         ON CONFLICT (business_category_id, version) WHERE owner_id IS NULL DO NOTHING`,
        [categoryId, MODEL_VERSION, `${t.name} default`, 'Heuristic preset. Not empirically validated.'],
      );
      const config = await client.query<{ id: string }>(
        `SELECT id FROM scoring_configs WHERE business_category_id = $1 AND version = 1 AND owner_id IS NULL`,
        [categoryId],
      );
      const configId = config.rows[0].id;

      for (const [position, f] of FACTORS.entries()) {
        await client.query(
          `INSERT INTO scoring_factors
             (scoring_config_id, factor_code, name, weight, position, normalization_method, is_required)
           VALUES ($1, $2::"FactorCode", $3, $4, $5, $6, $7)
           ON CONFLICT (scoring_config_id, factor_code) DO NOTHING`,
          [configId, f.code, f.name, DEFAULT_WEIGHTS[f.code], position, f.method, f.required],
        );
      }
    }

    await client.query('COMMIT');
    console.log(`Seeded demo user, ${seedData.types.length} business categories and their default scoring configs.`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
