import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, teamMembersTable, activityTable } from "@workspace/db";
import {
  AddTeamMemberBody,
  RemoveTeamMemberParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/team", async (_req, res): Promise<void> => {
  const members = await db.select().from(teamMembersTable);
  res.json(members);
});

router.post("/team", async (req, res): Promise<void> => {
  const parsed = AddTeamMemberBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const colors = ["#6366f1", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#3b82f6", "#ef4444", "#14b8a6"];
  const avatarColor = colors[Math.floor(Math.random() * colors.length)];

  const [member] = await db.insert(teamMembersTable).values({ ...parsed.data, avatarColor }).returning();

  await db.insert(activityTable).values({
    type: "added_member",
    description: `Added ${member.name} to the team`,
    entityType: "team_member",
    entityId: member.id,
    entityName: member.name,
    actorName: "You",
  });

  res.status(201).json(member);
});

router.delete("/team/:id", async (req, res): Promise<void> => {
  const params = RemoveTeamMemberParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [member] = await db.delete(teamMembersTable).where(eq(teamMembersTable.id, params.data.id)).returning();
  if (!member) {
    res.status(404).json({ error: "Team member not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
