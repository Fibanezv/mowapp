-- Dibujo elegido a mano para cada elemento. Vacío: el que le corresponde.
ALTER TABLE `farms` ADD COLUMN `design` VARCHAR(40) NULL;

ALTER TABLE `plots` ADD COLUMN `design` VARCHAR(40) NULL;

ALTER TABLE `crops` ADD COLUMN `design` VARCHAR(40) NULL;

ALTER TABLE `campaigns` ADD COLUMN `design` VARCHAR(40) NULL;

ALTER TABLE `inventory_items` ADD COLUMN `design` VARCHAR(40) NULL;
