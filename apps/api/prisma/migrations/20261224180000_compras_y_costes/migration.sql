-- Precio de la hora de trabajo: el de la empresa y el que se aplicó en cada labor.
ALTER TABLE `organizations` ADD COLUMN `hour_cost` DECIMAL(12, 4) NULL;
ALTER TABLE `activities` ADD COLUMN `hour_cost` DECIMAL(12, 4) NULL;

-- El coste del artículo pasa a ser el medio de lo que hay, y cada movimiento guarda el suyo.
-- Los que ya había toman el coste que tenía escrito su artículo.
ALTER TABLE `inventory_items` MODIFY `unit_cost` DECIMAL(18, 8) NULL;
ALTER TABLE `stock_movements`
    ADD COLUMN `purchase_id` CHAR(36) NULL,
    ADD COLUMN `unit_cost` DECIMAL(18, 8) NULL;
UPDATE `stock_movements` m
    JOIN `inventory_items` i ON i.`id` = m.`item_id`
    SET m.`unit_cost` = i.`unit_cost`;

CREATE TABLE `suppliers` (
    `id` CHAR(36) NOT NULL,
    `organization_id` CHAR(36) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `tax_id` VARCHAR(20) NULL,
    `email` VARCHAR(254) NULL,
    `phone` VARCHAR(40) NULL,
    `address` VARCHAR(200) NULL,
    `notes` TEXT NULL,
    `archived_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `purchases` (
    `id` CHAR(36) NOT NULL,
    `organization_id` CHAR(36) NOT NULL,
    `supplier_id` CHAR(36) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    `date` DATE NOT NULL,
    `received_at` DATE NULL,
    `reference` VARCHAR(60) NULL,
    `notes` TEXT NULL,
    `total_cents` INTEGER NOT NULL,
    `idempotency_key` VARCHAR(100) NOT NULL,
    `request_hash` CHAR(64) NOT NULL,
    `created_by_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `purchases_organization_id_date_idx`(`organization_id`, `date`),
    UNIQUE INDEX `purchases_organization_id_idempotency_key_key`(`organization_id`, `idempotency_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `purchase_lines` (
    `id` CHAR(36) NOT NULL,
    `purchase_id` CHAR(36) NOT NULL,
    `position` INTEGER NOT NULL DEFAULT 0,
    `description` VARCHAR(200) NOT NULL,
    `quantity` DECIMAL(14, 3) NOT NULL,
    `unit_price` DECIMAL(12, 4) NOT NULL,
    `total_cents` INTEGER NOT NULL,
    `inventory_item_id` CHAR(36) NULL,
    `unit` VARCHAR(20) NULL,
    `lot_code` VARCHAR(80) NULL,
    `expires_at` DATE NULL,
    `movement_id` CHAR(36) NULL,

    UNIQUE INDEX `purchase_lines_movement_id_key`(`movement_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `expenses` (
    `id` CHAR(36) NOT NULL,
    `organization_id` CHAR(36) NOT NULL,
    `category` VARCHAR(20) NOT NULL,
    `concept` VARCHAR(200) NULL,
    `date` DATE NOT NULL,
    `amount_cents` INTEGER NOT NULL,
    `supplier_id` CHAR(36) NULL,
    `plot_id` CHAR(36) NULL,
    `planting_id` CHAR(36) NULL,
    `notes` TEXT NULL,
    `created_by_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `expenses_organization_id_date_idx`(`organization_id`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `purchases` ADD CONSTRAINT `purchases_total_check` CHECK (`total_cents` >= 0);
ALTER TABLE `expenses` ADD CONSTRAINT `expenses_amount_check` CHECK (`amount_cents` > 0);

ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_purchase_id_fkey` FOREIGN KEY (`purchase_id`) REFERENCES `purchases`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `suppliers` ADD CONSTRAINT `suppliers_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `purchases` ADD CONSTRAINT `purchases_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `purchases` ADD CONSTRAINT `purchases_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `purchases` ADD CONSTRAINT `purchases_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `purchase_lines` ADD CONSTRAINT `purchase_lines_purchase_id_fkey` FOREIGN KEY (`purchase_id`) REFERENCES `purchases`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `purchase_lines` ADD CONSTRAINT `purchase_lines_inventory_item_id_fkey` FOREIGN KEY (`inventory_item_id`) REFERENCES `inventory_items`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `purchase_lines` ADD CONSTRAINT `purchase_lines_movement_id_fkey` FOREIGN KEY (`movement_id`) REFERENCES `stock_movements`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `expenses` ADD CONSTRAINT `expenses_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `expenses` ADD CONSTRAINT `expenses_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `expenses` ADD CONSTRAINT `expenses_plot_id_fkey` FOREIGN KEY (`plot_id`) REFERENCES `plots`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `expenses` ADD CONSTRAINT `expenses_planting_id_fkey` FOREIGN KEY (`planting_id`) REFERENCES `plantings`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `expenses` ADD CONSTRAINT `expenses_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
