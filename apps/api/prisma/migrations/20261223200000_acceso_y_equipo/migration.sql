-- Las sesiones abiertas no tienen los datos nuevos: hay que volver a entrar.
DELETE FROM `login_sessions`;

-- AlterTable
ALTER TABLE `login_attempts` DROP COLUMN `blocked_until`;

-- AlterTable
ALTER TABLE `login_sessions` ADD COLUMN `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `device` VARCHAR(80) NOT NULL DEFAULT '',
    ADD COLUMN `last_seen_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `public_id` CHAR(36) NOT NULL;

-- AlterTable
ALTER TABLE `memberships` ADD COLUMN `active` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

-- AlterTable
ALTER TABLE `organizations` ADD COLUMN `address` VARCHAR(200) NULL,
    ADD COLUMN `area_unit` VARCHAR(4) NOT NULL DEFAULT 'ha',
    ADD COLUMN `phone` VARCHAR(40) NULL,
    ADD COLUMN `tax_id` VARCHAR(20) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `login_sessions_public_id_key` ON `login_sessions`(`public_id`);

