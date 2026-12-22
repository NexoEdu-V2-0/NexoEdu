-- CreateTable
CREATE TABLE "school_metrics_daily" (
    "id" UUID NOT NULL,
    "metric_date" DATE NOT NULL,
    "tenant_id" UUID NOT NULL,
    "metric_key" VARCHAR NOT NULL,
    "category" VARCHAR NOT NULL DEFAULT 'all',
    "dimension_key" VARCHAR NOT NULL,
    "dimension_value" VARCHAR NOT NULL,
    "value" DECIMAL(14,0) NOT NULL,

    CONSTRAINT "school_metrics_daily_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "district_metrics_daily" (
    "id" UUID NOT NULL,
    "metric_date" DATE NOT NULL,
    "metric_key" VARCHAR NOT NULL,
    "category" VARCHAR NOT NULL DEFAULT 'all',
    "dimension_key" VARCHAR NOT NULL,
    "dimension_value" VARCHAR NOT NULL,
    "value" DECIMAL(14,0) NOT NULL,

    CONSTRAINT "district_metrics_daily_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_metrics_watermarks" (
    "tenant_id" UUID NOT NULL,
    "last_metric_date" DATE NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "school_metrics_watermarks_pkey" PRIMARY KEY ("tenant_id")
);

-- CreateIndex
CREATE INDEX "school_metrics_daily_tenant_id_metric_key_metric_date_idx" ON "school_metrics_daily"("tenant_id", "metric_key", "metric_date");

-- CreateIndex
CREATE UNIQUE INDEX "school_metrics_daily_metric_date_tenant_id_metric_key_categ_key" ON "school_metrics_daily"("metric_date", "tenant_id", "metric_key", "category", "dimension_key", "dimension_value");

-- CreateIndex
CREATE INDEX "district_metrics_daily_metric_key_metric_date_idx" ON "district_metrics_daily"("metric_key", "metric_date");

-- CreateIndex
CREATE UNIQUE INDEX "district_metrics_daily_metric_date_metric_key_category_dime_key" ON "district_metrics_daily"("metric_date", "metric_key", "category", "dimension_key", "dimension_value");

-- AddForeignKey
ALTER TABLE "school_metrics_daily" ADD CONSTRAINT "school_metrics_daily_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "school_metrics_watermarks" ADD CONSTRAINT "school_metrics_watermarks_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;
