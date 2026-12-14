import { Router, type IRouter } from "express";
import accountsRouter from "./accounts";
import adminRouter from "./admin";
import ordersRouter from "./orders";
import productsRouter from "./products";
import reservationsRouter from "./reservations";
import { optionalBakeryAuth } from "./auth";

const router: IRouter = Router();

router.use(optionalBakeryAuth);
router.use(productsRouter);
router.use(accountsRouter);
router.use(ordersRouter);
router.use(reservationsRouter);
router.use(adminRouter);

export default router;
