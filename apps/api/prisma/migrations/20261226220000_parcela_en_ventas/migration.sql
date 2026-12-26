-- Parcela de lo que se vende sin lote.
ALTER TABLE `order_lines` ADD COLUMN `plot_id` CHAR(36) NULL;

ALTER TABLE `order_lines` ADD CONSTRAINT `order_lines_plot_id_fkey` FOREIGN KEY (`plot_id`) REFERENCES `plots`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
