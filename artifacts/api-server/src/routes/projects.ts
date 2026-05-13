import { Router, type IRouter } from "express";
import { eq, and, sql } from "drizzle-orm";
import { db, projectsTable, tasksTable, activityTable } from "@workspace/db";
import {
  ListProjectsQueryParams,
  CreateProjectBody,
  UpdateProjectBody,
  GetProjectParams,
  UpdateProjectParams,
  DeleteProjectParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/projects", async (req, res): Promise<void> => {
  const params = ListProjectsQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const userId = req.auth?.userId ?? "anonymous";
  const conditions: ReturnType<typeof eq>[] = [eq(projectsTable.userId, userId)];
  if (params.data.status) {
    conditions.push(eq(projectsTable.status, params.data.status));
  }
  if (params.data.priority) {
    conditions.push(eq(projectsTable.priority, params.data.priority));
  }

  const projects = await db.select().from(projectsTable).where(and(...conditions));

  const taskCounts = await db
    .select({
      projectId: tasksTable.projectId,
      total: sql<number>`count(*)::int`,
      completed: sql<number>`count(*) filter (where ${tasksTable.status} = 'completed')::int`,
    })
    .from(tasksTable)
    .groupBy(tasksTable.projectId);

  const countMap = new Map(taskCounts.map((t) => [t.projectId, t]));

  const result = projects.map((p) => {
    const counts = countMap.get(p.id);
    return {
      ...p,
      taskCount: counts?.total ?? 0,
      completedTaskCount: counts?.completed ?? 0,
    };
  });

  res.json(result);
});

router.post("/projects", async (req, res): Promise<void> => {
  const parsed = CreateProjectBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const userId = req.auth?.userId ?? "anonymous";
  const [project] = await db.insert(projectsTable).values({ ...parsed.data, userId }).returning();

  await db.insert(activityTable).values({
    type: "created",
    description: `Created project "${project.name}"`,
    entityType: "project",
    entityId: project.id,
    entityName: project.name,
    actorName: "You",
  });

  res.status(201).json({ ...project, taskCount: 0, completedTaskCount: 0 });
});

router.get("/projects/:id", async (req, res): Promise<void> => {
  const params = GetProjectParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, params.data.id));
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }

  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      completed: sql<number>`count(*) filter (where ${tasksTable.status} = 'completed')::int`,
    })
    .from(tasksTable)
    .where(eq(tasksTable.projectId, project.id));

  res.json({
    ...project,
    taskCount: counts?.total ?? 0,
    completedTaskCount: counts?.completed ?? 0,
  });
});

router.patch("/projects/:id", async (req, res): Promise<void> => {
  const params = UpdateProjectParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateProjectBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [project] = await db
    .update(projectsTable)
    .set(parsed.data)
    .where(eq(projectsTable.id, params.data.id))
    .returning();

  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }

  await db.insert(activityTable).values({
    type: "updated",
    description: `Updated project "${project.name}"`,
    entityType: "project",
    entityId: project.id,
    entityName: project.name,
    actorName: "You",
  });

  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      completed: sql<number>`count(*) filter (where ${tasksTable.status} = 'completed')::int`,
    })
    .from(tasksTable)
    .where(eq(tasksTable.projectId, project.id));

  res.json({ ...project, taskCount: counts?.total ?? 0, completedTaskCount: counts?.completed ?? 0 });
});

router.delete("/projects/:id", async (req, res): Promise<void> => {
  const params = DeleteProjectParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [project] = await db.delete(projectsTable).where(eq(projectsTable.id, params.data.id)).returning();
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }

  await db.insert(activityTable).values({
    type: "deleted",
    description: `Deleted project "${project.name}"`,
    entityType: "project",
    entityId: project.id,
    entityName: project.name,
    actorName: "You",
  });

  res.sendStatus(204);
});

export default router;
