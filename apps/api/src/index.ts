import Fastify from "fastify";
import cookie from "@fastify/cookie";
import { authRoutes } from "./routes/auth.js";
import { cartRoutes } from "./routes/cart.js";
import { productRoutes } from "./routes/products.js";

const app = Fastify({ logger: true });

app.get("/health", async () => ({ status: "ok" }));
await app.register(cookie);
await app.register(authRoutes);
await app.register(cartRoutes);
await app.register(productRoutes);

const port = Number(process.env.API_PORT ?? 4000);
await app.listen({ host: "0.0.0.0", port });
