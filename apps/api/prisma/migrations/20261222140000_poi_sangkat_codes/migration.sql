-- AlterTable
ALTER TABLE "points_of_interest" ADD COLUMN     "khan_code" VARCHAR(50),
ADD COLUMN     "sangkat_pcode" VARCHAR(20);

-- CreateIndex
CREATE INDEX "points_of_interest_sangkat_pcode_idx" ON "points_of_interest"("sangkat_pcode");

-- CreateIndex
CREATE INDEX "points_of_interest_khan_code_idx" ON "points_of_interest"("khan_code");

-- AddForeignKey
ALTER TABLE "points_of_interest" ADD CONSTRAINT "points_of_interest_sangkat_pcode_fkey" FOREIGN KEY ("sangkat_pcode") REFERENCES "sangkats"("pcode") ON DELETE SET NULL ON UPDATE CASCADE;
