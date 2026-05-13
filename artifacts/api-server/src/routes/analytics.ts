import { Router, type IRouter } from "express";
import { eq, sql, and, gte } from "drizzle-orm";
import { db, projectsTable, tasksTable, teamMembersTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/analytics/summary", async (req, res): Promise<void> => {
  const userId = req.auth?.userId ?? "anonymous";

  const [projectStats] = await db
    .select({
      total: sql<number>`count(*)::int`,
      active: sql<number>`count(*) filter (where ${projectsTable.status} = 'active')::int`,
    })
    .from(projectsTable)
    .where(eq(projectsTable.userId, userId));

  const [taskStats] = await db
    .select({
      total: sql<number>`count(*)::int`,
      completed: sql<number>`count(*) filter (where ${tasksTable.status} = 'completed')::int`,
      pending: sql<number>`count(*) filter (where ${tasksTable.status} != 'completed' and ${tasksTable.status} != 'cancelled')::int`,
      overdue: sql<number>`count(*) filter (where ${tasksTable.dueDate} < current_date::text and ${tasksTable.status} != 'completed' and ${tasksTable.status} != 'cancelled')::int`,
    })
    .from(tasksTable)
    .where(eq(tasksTable.userId, userId));

  const [teamStats] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(teamMembersTable);

  const total = taskStats?.total ?? 0;
  const completed = taskStats?.completed ?? 0;
  const productivity = total > 0 ? Math.round((completed / total) * 100) : 0;

  res.json({
    totalProjects: projectStats?.total ?? 0,
    totalTasks: total,
    completedTasks: completed,
    pendingTasks: taskStats?.pending ?? 0,
    productivityPercentage: productivity,
    overdueCount: taskStats?.overdue ?? 0,
    teamSize: teamStats?.count ?? 0,
    activeProjectsCount: projectStats?.active ?? 0,
  });
});

router.get("/analytics/productivity", async (req, res): Promise<void> => {
  const userId = req.auth?.userId ?? "anonymous";

  const weeks: { week: string; completed: number; created: number; productivity: number }[] = [];

  for (let i = 7; i >= 0; i--) {
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - i * 7);
    weekStart.setHours(0, 0, 0, 0);

    const weekLabel = weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" });

    const [stats] = await db
      .select({
        completed: sql<number>`count(*) filter (where ${tasksTable.status} = 'completed')::int`,
        created: sql<number>`count(*)::int`,
      })
      .from(tasksTable)
      .where(
        and(
          eq(tasksTable.userId, userId),
          gte(tasksTable.createdAt, weekStart),
        ),
      );

    const created = stats?.created ?? 0;
    const completed = stats?.completed ?? 0;
    const productivity = created > 0 ? Math.round((completed / created) * 100) : 0;

    weeks.push({ week: weekLabel, completed, created, productivity });
  }

  res.json(weeks);
});

router.get("/analytics/projects/progress", async (req, res): Promise<void> => {
  const userId = req.auth?.userId ?? "anonymous";
  const projects = await db.select().from(projectsTable).where(eq(projectsTable.userId, userId));

  const result = await Promise.all(
    projects.map(async (p) => {
      const [counts] = await db
        .select({
          total: sql<number>`count(*)::int`,
          completed: sql<number>`count(*) filter (where ${tasksTable.status} = 'completed')::int`,
        })
        .from(tasksTable)
        .where(eq(tasksTable.projectId, p.id));

      const total = counts?.total ?? 0;
      const completed = counts?.completed ?? 0;
      const progress = total > 0 ? Math.round((completed / total) * 100) : 0;

      return {
        id: p.id,
        name: p.name,
        totalTasks: total,
        completedTasks: completed,
        progress,
        status: p.status,
        priority: p.priority,
      };
    }),
  );

  res.json(result);
});

router.get("/analytics/tasks/by-status", async (req, res): Promise<void> => {
  const userId = req.auth?.userId ?? "anonymous";

  const counts = await db
    .select({
      status: tasksTable.status,
      count: sql<number>`count(*)::int`,
    })
    .from(tasksTable)
    .where(eq(tasksTable.userId, userId))
    .groupBy(tasksTable.status);

  res.json(counts);
});

router.get("/analytics/ai-suggestions", async (req, res): Promise<void> => {
  const userId = req.auth?.userId ?? "anonymous";

  const [taskStats] = await db
    .select({
      total: sql<number>`count(*)::int`,
      completed: sql<number>`count(*) filter (where ${tasksTable.status} = 'completed')::int`,
      overdue: sql<number>`count(*) filter (where ${tasksTable.dueDate} < current_date::text and ${tasksTable.status} != 'completed' and ${tasksTable.status} != 'cancelled')::int`,
      highPriority: sql<number>`count(*) filter (where ${tasksTable.priority} in ('high','urgent') and ${tasksTable.status} != 'completed')::int`,
      inProgress: sql<number>`count(*) filter (where ${tasksTable.status} = 'in_progress')::int`,
    })
    .from(tasksTable)
    .where(eq(tasksTable.userId, userId));

  const [projectStats] = await db
    .select({
      total: sql<number>`count(*)::int`,
      completed: sql<number>`count(*) filter (where ${projectsTable.status} = 'completed')::int`,
    })
    .from(projectsTable)
    .where(eq(projectsTable.userId, userId));

  const suggestions: {
    id: string;
    type: string;
    message: string;
    severity: string;
    actionable: boolean;
    relatedEntityType: string | null;
    relatedEntityId: number | null;
  }[] = [];

  const overdue = taskStats?.overdue ?? 0;
  const highPriority = taskStats?.highPriority ?? 0;
  const total = taskStats?.total ?? 0;
  const completed = taskStats?.completed ?? 0;
  const inProgress = taskStats?.inProgress ?? 0;
  const productivity = total > 0 ? Math.round((completed / total) * 100) : 0;

  if (overdue > 0) {
    suggestions.push({
      id: "overdue-tasks",
      type: "warning",
      message: `${overdue} task${overdue > 1 ? "s are" : " is"} overdue and need immediate attention`,
      severity: "high",
      actionable: true,
      relatedEntityType: "task",
      relatedEntityId: null,
    });
  }

  if (highPriority > 0) {
    suggestions.push({
      id: "high-priority",
      type: "alert",
      message: `${highPriority} high-priority task${highPriority > 1 ? "s" : ""} still pending — consider prioritizing now`,
      severity: "high",
      actionable: true,
      relatedEntityType: "task",
      relatedEntityId: null,
    });
  }

  if (productivity < 50 && total > 3) {
    suggestions.push({
      id: "low-productivity",
      type: "warning",
      message: `Your productivity is at ${productivity}% — try breaking large tasks into smaller ones`,
      severity: "medium",
      actionable: true,
      relatedEntityType: null,
      relatedEntityId: null,
    });
  } else if (productivity >= 80) {
    suggestions.push({
      id: "great-productivity",
      type: "success",
      message: `Excellent work! You're at ${productivity}% productivity — keep up the momentum`,
      severity: "low",
      actionable: false,
      relatedEntityType: null,
      relatedEntityId: null,
    });
  }

  if (inProgress > 5) {
    suggestions.push({
      id: "too-many-in-progress",
      type: "warning",
      message: `You have ${inProgress} tasks in progress — consider focusing on fewer tasks at once`,
      severity: "medium",
      actionable: true,
      relatedEntityType: "task",
      relatedEntityId: null,
    });
  }

  const totalProjects = projectStats?.total ?? 0;
  const completedProjects = projectStats?.completed ?? 0;
  if (totalProjects > 0) {
    const projectCompletion = Math.round((completedProjects / totalProjects) * 100);
    suggestions.push({
      id: "project-progress",
      type: "info",
      message: `Project completion rate is ${projectCompletion}% — ${totalProjects - completedProjects} active project${totalProjects - completedProjects !== 1 ? "s" : ""} in progress`,
      severity: "low",
      actionable: false,
      relatedEntityType: "project",
      relatedEntityId: null,
    });
  }

  if (suggestions.length === 0) {
    suggestions.push({
      id: "all-good",
      type: "success",
      message: "Everything looks great! Add tasks and projects to get personalized suggestions",
      severity: "low",
      actionable: false,
      relatedEntityType: null,
      relatedEntityId: null,
    });
  }

  res.json(suggestions);
});

export default router;
