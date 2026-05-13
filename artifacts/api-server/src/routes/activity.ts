import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import { db, activityTable } from "@workspace/db";
import { ListActivityQueryParams } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/activity", async (req, res): Promise<void> => {
  const params = ListActivityQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const limit = Number(params.data.limit ?? 20);

  let activities;
  if (params.data.projectId) {
    activities = await db
      .select()
      .from(activityTable)
      .where(eq(activityTable.entityId, Number(params.data.projectId)))
      .orderBy(desc(activityTable.createdAt))
      .limit(limit);
  } else {
    activities = await db
      .select()
      .from(activityTable)
      .orderBy(desc(activityTable.createdAt))
      .limit(limit);
  }

  res.json(activities);
});

export default router;
