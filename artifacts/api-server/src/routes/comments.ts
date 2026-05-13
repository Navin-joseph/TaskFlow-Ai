import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, commentsTable } from "@workspace/db";
import { ListCommentsQueryParams, CreateCommentBody } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/comments", async (req, res): Promise<void> => {
  const params = ListCommentsQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const conditions: ReturnType<typeof eq>[] = [];
  if (params.data.projectId) {
    conditions.push(eq(commentsTable.projectId, Number(params.data.projectId)));
  }
  if (params.data.taskId) {
    conditions.push(eq(commentsTable.taskId, Number(params.data.taskId)));
  }

  const comments = conditions.length > 0
    ? await db.select().from(commentsTable).where(and(...conditions))
    : await db.select().from(commentsTable);

  res.json(comments);
});

router.post("/comments", async (req, res): Promise<void> => {
  const parsed = CreateCommentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const colors = ["#6366f1", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#3b82f6", "#ef4444", "#14b8a6"];
  const authorColor = colors[Math.floor(Math.random() * colors.length)];

  const [comment] = await db.insert(commentsTable).values({ ...parsed.data, authorColor }).returning();
  res.status(201).json(comment);
});

export default router;
