import type { FastifyPluginAsync } from "fastify";
import { productListQuerySchema } from "@cartwheel/shared";
import { getProductBySlug, InvalidProductCursorError, listProducts } from "../catalog/service.js";

export const productRoutes: FastifyPluginAsync = async (app) => {
  app.get("/products", async (request, reply) => {
    const parsedQuery = productListQuerySchema.safeParse(request.query);

    if (!parsedQuery.success) {
      return reply.code(400).send({
        error: "Invalid product query.",
        details: parsedQuery.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    try {
      return await listProducts(parsedQuery.data);
    } catch (error) {
      if (error instanceof InvalidProductCursorError) {
        return reply.code(400).send({ error: error.message });
      }

      throw error;
    }
  });

  app.get<{ Params: { slug: string } }>("/products/:slug", async (request, reply) => {
    const product = await getProductBySlug(request.params.slug);
    if (!product) {
      return reply.code(404).send({ error: "Product not found." });
    }
    return product;
  });
};
