import { Router, type IRouter } from "express";
import { eq, and, ilike, sql } from "drizzle-orm";
import { db, tasksTable, activityTable } from "@workspace/db";
import {
  ListTasksQueryParams,
  CreateTaskBody,
  UpdateTaskBody,
  GetTaskParams,
  UpdateTaskParams,
  DeleteTaskParams,
  ToggleTaskCompleteParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/tasks", async (req, res): Promise<void> => {
  const params = ListTasksQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const userId = req.auth?.userId ?? "anonymous";
  const conditions: ReturnType<typeof eq>[] = [eq(tasksTable.userId, userId)];

  if (params.data.projectId) {
    conditions.push(eq(tasksTable.projectId, Number(params.data.projectId)));
  }
  if (params.data.status) {
    conditions.push(eq(tasksTable.status, params.data.status));
  }
  if (params.data.priority) {
    conditions.push(eq(tasksTable.priority, params.data.priority));
  }
  if (params.data.search) {
    conditions.push(ilike(tasksTable.title, `%${params.data.search}%`));
  }

  const tasks = await db.select().from(tasksTable).where(and(...conditions));

  if (params.data.tag) {
    const filtered = tasks.filter((t) => t.tags.includes(params.data.tag!));
    res.json(filtered);
    return;
  }

  res.json(tasks);
});

router.post("/tasks", async (req, res): Promise<void> => {
  const parsed = CreateTaskBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const userId = req.auth?.userId ?? "anonymous";
  const [task] = await db.insert(tasksTable).values({ ...parsed.data, userId }).returning();

  await db.insert(activityTable).values({
    type: "created",
    description: `Created task "${task.title}"`,
    entityType: "task",
    entityId: task.id,
    entityName: task.title,
    actorName: "You",
  });

  res.status(201).json(task);
});

router.get("/tasks/:id", async (req, res): Promise<void> => {
  const params = GetTaskParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [task] = await db.select().from(tasksTable).where(eq(tasksTable.id, params.data.id));
  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  res.json(task);
});

router.patch("/tasks/:id", async (req, res): Promise<void> => {
  const params = UpdateTaskParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateTaskBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [task] = await db
    .update(tasksTable)
    .set(parsed.data)
    .where(eq(tasksTable.id, params.data.id))
    .returning();

  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  await db.insert(activityTable).values({
    type: "updated",
    description: `Updated task "${task.title}"`,
    entityType: "task",
    entityId: task.id,
    entityName: task.title,
    actorName: "You",
  });

  res.json(task);
});

router.delete("/tasks/:id", async (req, res): Promise<void> => {
  const params = DeleteTaskParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [task] = await db.delete(tasksTable).where(eq(tasksTable.id, params.data.id)).returning();
  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  await db.insert(activityTable).values({
    type: "deleted",
    description: `Deleted task "${task.title}"`,
    entityType: "task",
    entityId: task.id,
    entityName: task.title,
    actorName: "You",
  });

  res.sendStatus(204);
});

router.patch("/tasks/:id/complete", async (req, res): Promise<void> => {
  const params = ToggleTaskCompleteParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [existing] = await db.select().from(tasksTable).where(eq(tasksTable.id, params.data.id));
  if (!existing) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  const newStatus = existing.status === "completed" ? "todo" : "completed";
  const [task] = await db
    .update(tasksTable)
    .set({ status: newStatus })
    .where(eq(tasksTable.id, params.data.id))
    .returning();

  if (newStatus === "completed") {
    await db.insert(activityTable).values({
      type: "completed",
      description: `Completed task "${task.title}"`,
      entityType: "task",
      entityId: task.id,
      entityName: task.title,
      actorName: "You",
    });
  }

  res.json(task);
});

export default router;
