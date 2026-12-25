export const DataMode = {
    live: 'live',
    cached: 'cached',
    bundled: 'bundled',
    synthetic: 'synthetic'
};
export const AreaType = {
    country: 'country',
    city: 'city',
    district: 'district',
    commune: 'commune',
    quarter: 'quarter'
};
export const ElementType = {
    node: 'node',
    way: 'way',
    relation: 'relation',
    synthetic: 'synthetic'
};
export const ImportJobStatus = {
    pending: 'pending',
    running: 'running',
    completed: 'completed',
    failed: 'failed',
    cancelled: 'cancelled'
};
export const ProjectStatus = {
    active: 'active',
    archived: 'archived',
    completed: 'completed'
};
export const SearchStatus = {
    pending: 'pending',
    processing: 'processing',
    completed: 'completed',
    failed: 'failed',
    cancelled: 'cancelled'
};
export const GenerationMethod = {
    curated_demo: 'curated_demo',
    grid: 'grid',
    manual: 'manual',
    imported: 'imported'
};
export const AnalysisStatus = {
    pending: 'pending',
    processing: 'processing',
    completed: 'completed',
    failed: 'failed'
};
export const Confidence = {
    high: 'high',
    medium: 'medium',
    low: 'low'
};
export const FactorCode = {
    population: 'population',
    target: 'target',
    competition: 'competition',
    accessibility: 'accessibility',
    facilities: 'facilities'
};
export const FactorDataStatus = {
    available: 'available',
    partial: 'partial',
    missing: 'missing',
    not_applicable: 'not_applicable',
    estimated: 'estimated'
};
export const AiRole = {
    user: 'user',
    assistant: 'assistant',
    system: 'system',
    tool: 'tool'
};
export const AiMessageStatus = {
    pending: 'pending',
    completed: 'completed',
    failed: 'failed'
};
export const UserRole = {
    user: 'user',
    admin: 'admin',
    super_admin: 'super_admin'
};
export const EmailTokenPurpose = {
    verify_email: 'verify_email',
    reset_password: 'reset_password',
    change_email: 'change_email'
};
export const SubscriptionStatus = {
    active: 'active',
    pending: 'pending',
    expired: 'expired',
    cancelled: 'cancelled',
    suspended: 'suspended'
};
export const UpgradeRequestStatus = {
    pending: 'pending',
    under_review: 'under_review',
    awaiting_payment: 'awaiting_payment',
    approved: 'approved',
    rejected: 'rejected',
    cancelled: 'cancelled',
    activated: 'activated'
};
export const UpgradeRequestType = {
    upgrade: 'upgrade',
    downgrade: 'downgrade',
    renewal: 'renewal',
    enterprise_quote: 'enterprise_quote'
};
export const BillingPeriod = {
    monthly: 'monthly',
    yearly: 'yearly'
};
export const PaymentStatus = {
    not_applicable: 'not_applicable',
    awaiting_verification: 'awaiting_verification',
    paid: 'paid',
    failed: 'failed'
};
export const UsageStatus = {
    reserved: 'reserved',
    committed: 'committed',
    released: 'released'
};
export const RunStatus = {
    draft: 'draft',
    queued: 'queued',
    running: 'running',
    done: 'done',
    failed: 'failed',
    archived: 'archived',
    cancelled: 'cancelled'
};
//# sourceMappingURL=enums.js.map