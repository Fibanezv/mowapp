-- AlterTable
ALTER TABLE `activities` ADD COLUMN `created_by_id` CHAR(36) NULL,
    ADD COLUMN `destination` VARCHAR(80) NULL,
    ADD COLUMN `people` INTEGER NULL,
    ADD COLUMN `quality` VARCHAR(40) NULL,
    ADD COLUMN `task_id` CHAR(36) NULL;

-- AlterTable
ALTER TABLE `tasks` ADD COLUMN `assignee_id` CHAR(36) NULL,
    ADD COLUMN `completed_at` DATETIME(3) NULL,
    ADD COLUMN `kind` VARCHAR(40) NULL,
    ADD COLUMN `notes` TEXT NULL,
    ADD COLUMN `previous_id` CHAR(36) NULL,
    ADD COLUMN `repeat_every` VARCHAR(20) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `activities_task_id_key` ON `activities`(`task_id`);

-- CreateIndex
CREATE UNIQUE INDEX `tasks_previous_id_key` ON `tasks`(`previous_id`);

-- AddForeignKey
ALTER TABLE `tasks` ADD CONSTRAINT `tasks_assignee_id_fkey` FOREIGN KEY (`assignee_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activities` ADD CONSTRAINT `activities_task_id_fkey` FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activities` ADD CONSTRAINT `activities_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

