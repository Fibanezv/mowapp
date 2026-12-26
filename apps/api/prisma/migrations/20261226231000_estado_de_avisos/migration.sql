-- Además de si se ha leído, cuándo se ha completado un aviso y qué decía.
RENAME TABLE `notice_reads` TO `notice_states`;

ALTER TABLE `notice_states` DROP FOREIGN KEY `notice_reads_user_id_fkey`;

ALTER TABLE `notice_states` DROP FOREIGN KEY `notice_reads_organization_id_fkey`;

ALTER TABLE `notice_states`
    MODIFY `read_at` DATETIME(3) NULL,
    ADD COLUMN `data` JSON NULL,
    ADD COLUMN `done_at` DATETIME(3) NULL,
    RENAME INDEX `notice_reads_organization_id_fkey` TO `notice_states_organization_id_fkey`;

ALTER TABLE `notice_states` ADD CONSTRAINT `notice_states_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `notice_states` ADD CONSTRAINT `notice_states_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
