-- Clientes: datos fiscales, entrega y archivado.
ALTER TABLE `customers`
    ADD COLUMN `tax_id` VARCHAR(20) NULL,
    ADD COLUMN `address` VARCHAR(200) NULL,
    ADD COLUMN `delivery_address` VARCHAR(200) NULL,
    ADD COLUMN `notes` TEXT NULL,
    ADD COLUMN `archived_at` DATETIME(3) NULL,
    ADD COLUMN `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

-- Existencias reservadas por los pedidos confirmados. Nunca más de las que hay.
ALTER TABLE `inventory_items` ADD COLUMN `reserved` DECIMAL(14, 3) NOT NULL DEFAULT 0;
ALTER TABLE `inventory_items` ADD CONSTRAINT `inventory_items_reserved_check` CHECK (`reserved` >= 0 AND `reserved` <= `quantity`);
ALTER TABLE `lots` ADD COLUMN `reserved` DECIMAL(14, 3) NOT NULL DEFAULT 0;
ALTER TABLE `lots` ADD CONSTRAINT `lots_reserved_check` CHECK (`reserved` >= 0 AND `reserved` <= `quantity`);

-- Pedidos: número, fechas y estado. El cobro va aparte, así que los de antes, que ya habían salido, quedan entregados.
ALTER TABLE `sales_orders`
    ADD COLUMN `number` INTEGER NULL,
    ADD COLUMN `date` DATE NULL,
    ADD COLUMN `due_at` DATE NULL,
    ADD COLUMN `delivered_at` DATE NULL,
    ADD COLUMN `notes` TEXT NULL,
    ADD COLUMN `returned_cents` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `request_hash` CHAR(64) NULL,
    ADD COLUMN `created_by_id` CHAR(36) NULL;

UPDATE `sales_orders` o
    JOIN (
        SELECT `id`, ROW_NUMBER() OVER (PARTITION BY `organization_id` ORDER BY `created_at`, `id`) AS `n`
        FROM `sales_orders`
    ) s ON s.`id` = o.`id`
    SET o.`number` = s.`n`, o.`date` = DATE(o.`created_at`);
UPDATE `sales_orders` SET `status` = 'delivered', `delivered_at` = `date` WHERE `status` IN ('open', 'partial', 'paid');

ALTER TABLE `sales_orders`
    MODIFY `number` INTEGER NOT NULL,
    MODIFY `date` DATE NOT NULL,
    ADD CONSTRAINT `sales_orders_amounts_check` CHECK (`total_cents` >= 0 AND `returned_cents` >= 0 AND `paid_cents` >= 0);

-- Líneas: precio con decimales de céntimo, importe guardado y lote enlazado.
ALTER TABLE `order_lines`
    ADD COLUMN `position` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `unit_price` DECIMAL(12, 4) NULL,
    ADD COLUMN `total_cents` INTEGER NULL,
    ADD COLUMN `lot_id` CHAR(36) NULL,
    MODIFY `quantity` DECIMAL(14, 3) NOT NULL;

UPDATE `order_lines` SET `unit_price` = `unit_price_cents` / 100, `total_cents` = ROUND(`quantity` * `unit_price_cents`);
UPDATE `order_lines` l
    JOIN `lots` t ON t.`item_id` = l.`inventory_item_id` AND t.`code` = l.`lot_code`
    SET l.`lot_id` = t.`id`;
UPDATE `order_lines` SET `description` = LEFT(CONCAT(`description`, ' (lote ', `lot_code`, ')'), 200)
    WHERE `lot_code` IS NOT NULL AND `lot_id` IS NULL;

ALTER TABLE `order_lines`
    MODIFY `unit_price` DECIMAL(12, 4) NOT NULL,
    MODIFY `total_cents` INTEGER NOT NULL,
    DROP COLUMN `unit_price_cents`,
    DROP COLUMN `lot_code`;

-- Movimientos: se enlazan al pedido, que puede tener entrega, devoluciones y anulaciones.
ALTER TABLE `stock_movements` ADD COLUMN `order_id` CHAR(36) NULL;
UPDATE `stock_movements` m
    JOIN `order_lines` l ON l.`id` = m.`order_line_id`
    JOIN `sales_orders` o ON o.`id` = l.`order_id`
    SET m.`order_id` = o.`id`, m.`reason` = CONCAT('Pedido ', o.`number`);
ALTER TABLE `stock_movements` DROP FOREIGN KEY `stock_movements_order_line_id_fkey`;
DROP INDEX `stock_movements_order_line_id_key` ON `stock_movements`;
ALTER TABLE `stock_movements` DROP COLUMN `order_line_id`;

-- Cobros: fecha, forma de pago y anulación. Lo que constaba como cobrado sin su registro pasa a tenerlo.
ALTER TABLE `payment_records`
    ADD COLUMN `method` VARCHAR(20) NOT NULL DEFAULT 'otro',
    ADD COLUMN `date` DATE NULL,
    ADD COLUMN `notes` VARCHAR(200) NULL,
    ADD COLUMN `cancelled_at` DATETIME(3) NULL,
    ADD COLUMN `created_by_id` CHAR(36) NULL;
UPDATE `payment_records` SET `date` = DATE(`created_at`);
INSERT INTO `payment_records` (`id`, `organization_id`, `order_id`, `amount_cents`, `date`, `idempotency_key`, `created_at`)
    SELECT UUID(), o.`organization_id`, o.`id`, o.`paid_cents` - COALESCE(p.`total`, 0), o.`date`, 'migracion-ventas', o.`created_at`
    FROM `sales_orders` o
    LEFT JOIN (SELECT `order_id`, SUM(`amount_cents`) AS `total` FROM `payment_records` GROUP BY `order_id`) p
        ON p.`order_id` = o.`id`
    WHERE o.`paid_cents` <> COALESCE(p.`total`, 0);
ALTER TABLE `payment_records` MODIFY `date` DATE NOT NULL;

CREATE TABLE `order_counters` (
    `organization_id` CHAR(36) NOT NULL,
    `last_number` INTEGER NOT NULL,

    PRIMARY KEY (`organization_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `order_returns` (
    `id` CHAR(36) NOT NULL,
    `organization_id` CHAR(36) NOT NULL,
    `order_id` CHAR(36) NOT NULL,
    `date` DATE NOT NULL,
    `reason` VARCHAR(160) NULL,
    `cancelled_at` DATETIME(3) NULL,
    `idempotency_key` VARCHAR(100) NOT NULL,
    `created_by_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `order_returns_order_id_idempotency_key_key`(`order_id`, `idempotency_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `order_return_lines` (
    `id` CHAR(36) NOT NULL,
    `return_id` CHAR(36) NOT NULL,
    `order_line_id` CHAR(36) NULL,
    `description` VARCHAR(200) NOT NULL,
    `unit` VARCHAR(20) NULL,
    `quantity` DECIMAL(14, 3) NOT NULL,
    `amount_cents` INTEGER NOT NULL,
    `movement_id` CHAR(36) NULL,

    UNIQUE INDEX `order_return_lines_movement_id_key`(`movement_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `sales_orders_organization_id_date_idx` ON `sales_orders`(`organization_id`, `date`);

CREATE UNIQUE INDEX `sales_orders_organization_id_number_key` ON `sales_orders`(`organization_id`, `number`);

ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `sales_orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `sales_orders` ADD CONSTRAINT `sales_orders_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `order_lines` ADD CONSTRAINT `order_lines_lot_id_fkey` FOREIGN KEY (`lot_id`) REFERENCES `lots`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `payment_records` ADD CONSTRAINT `payment_records_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `order_returns` ADD CONSTRAINT `order_returns_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `order_returns` ADD CONSTRAINT `order_returns_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `sales_orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `order_returns` ADD CONSTRAINT `order_returns_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `order_return_lines` ADD CONSTRAINT `order_return_lines_return_id_fkey` FOREIGN KEY (`return_id`) REFERENCES `order_returns`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `order_return_lines` ADD CONSTRAINT `order_return_lines_order_line_id_fkey` FOREIGN KEY (`order_line_id`) REFERENCES `order_lines`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `order_return_lines` ADD CONSTRAINT `order_return_lines_movement_id_fkey` FOREIGN KEY (`movement_id`) REFERENCES `stock_movements`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO `order_counters` (`organization_id`, `last_number`)
    SELECT `organization_id`, MAX(`number`) FROM `sales_orders` GROUP BY `organization_id`;
