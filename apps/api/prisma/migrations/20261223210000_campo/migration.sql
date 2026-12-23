-- AlterTable
ALTER TABLE `campaigns` ADD COLUMN `closed_at` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `plantings` ADD COLUMN `crop_id` CHAR(36) NULL,
    ADD COLUMN `finished_at` DATE NULL,
    ADD COLUMN `notes` TEXT NULL,
    ADD COLUMN `plant_count` INTEGER NULL,
    ADD COLUMN `spacing` VARCHAR(40) NULL;

-- AlterTable
ALTER TABLE `plots` ADD COLUMN `archived_at` DATETIME(3) NULL,
    ADD COLUMN `declared_area_ha` DECIMAL(12, 4) NULL,
    ADD COLUMN `farm_id` CHAR(36) NULL,
    ADD COLUMN `irrigation` VARCHAR(20) NULL,
    ADD COLUMN `notes` TEXT NULL,
    ADD COLUMN `reference` VARCHAR(60) NULL,
    ADD COLUMN `soil` VARCHAR(80) NULL;

-- CreateTable
CREATE TABLE `farms` (
    `id` CHAR(36) NOT NULL,
    `organization_id` CHAR(36) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `location` VARCHAR(120) NULL,
    `notes` TEXT NULL,
    `archived_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `farms_organization_id_name_key`(`organization_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `crops` (
    `id` CHAR(36) NOT NULL,
    `organization_id` CHAR(36) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `permanent` BOOLEAN NOT NULL DEFAULT false,
    `varieties` JSON NOT NULL,
    `archived_at` DATETIME(3) NULL,

    UNIQUE INDEX `crops_organization_id_name_key`(`organization_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Los cultivos escritos a mano pasan al catálogo, con sus variedades.
INSERT INTO `crops` (`id`, `organization_id`, `name`, `varieties`)
SELECT UUID(), `organization_id`, MIN(`crop_name`), JSON_ARRAY() FROM `plantings` GROUP BY `organization_id`, `crop_name`;
UPDATE `plantings` p JOIN `crops` c ON c.`organization_id` = p.`organization_id` AND c.`name` = p.`crop_name` SET p.`crop_id` = c.`id`;
UPDATE `crops` c JOIN (
    SELECT `crop_id`, JSON_ARRAYAGG(`variety`) AS `list`
    FROM (SELECT DISTINCT `crop_id`, `variety` FROM `plantings` WHERE `variety` <> '') AS v GROUP BY `crop_id`
) AS x ON x.`crop_id` = c.`id` SET c.`varieties` = x.`list`;
ALTER TABLE `plantings` MODIFY `crop_id` CHAR(36) NOT NULL, DROP COLUMN `crop_name`;

-- Sin contorno, la superficie que hubiera solo pudo escribirse a mano.
UPDATE `plots` SET `declared_area_ha` = `area_ha` WHERE `polygon` IS NULL;

-- AddForeignKey
ALTER TABLE `farms` ADD CONSTRAINT `farms_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `plots` ADD CONSTRAINT `plots_farm_id_fkey` FOREIGN KEY (`farm_id`) REFERENCES `farms`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `crops` ADD CONSTRAINT `crops_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `plantings` ADD CONSTRAINT `plantings_crop_id_fkey` FOREIGN KEY (`crop_id`) REFERENCES `crops`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

