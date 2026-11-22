import { prisma } from "@/lib/db";

export function parseOptionalDate(value: unknown) {
  if (value == null || value === "") return null;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) throw new Error("Enter a valid date and time");
  return date;
}

export async function deliverDueTodoReminders() {
  const due = await prisma.todo.findMany({
    where: {
      status: "open",
      remindAt: { lte: new Date() },
      remindedAt: null,
    },
    select: { id: true, ownerId: true, title: true },
  });
  if (!due.length) return;

  await prisma.$transaction(async (tx) => {
    for (const task of due) {
      const claimed = await tx.todo.updateMany({
        where: { id: task.id, status: "open", remindedAt: null },
        data: { remindedAt: new Date() },
      });
      if (claimed.count === 0) continue;
      await tx.notification.create({
        data: {
          userId: task.ownerId,
          type: "task_reminder",
          message: `Reminder: ${task.title}`,
        },
      });
    }
  });
}
