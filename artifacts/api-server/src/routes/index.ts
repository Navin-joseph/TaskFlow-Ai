import { Router, type IRouter } from "express";
import healthRouter from "./health";
import projectsRouter from "./projects";
import tasksRouter from "./tasks";
import teamRouter from "./team";
import commentsRouter from "./comments";
import activityRouter from "./activity";
import analyticsRouter from "./analytics";

const router: IRouter = Router();

router.use(healthRouter);
router.use(projectsRouter);
router.use(tasksRouter);
router.use(teamRouter);
router.use(commentsRouter);
router.use(activityRouter);
router.use(analyticsRouter);

export default router;
