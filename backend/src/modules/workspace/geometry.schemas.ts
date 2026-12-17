import { z } from "zod";

const positionSchema = z.array(z.number().finite()).min(2).max(3).superRefine((position, context) => {
  const longitude = position[0];
  const latitude = position[1];
  if (longitude === undefined || longitude < -180 || longitude > 180) {
    context.addIssue({ code: "custom", message: "Longitude must be between -180 and 180." });
  }
  if (latitude === undefined || latitude < -90 || latitude > 90) {
    context.addIssue({ code: "custom", message: "Latitude must be between -90 and 90." });
  }
});

const linearRingSchema = z.array(positionSchema).min(4).superRefine((ring, context) => {
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (!first || !last || first.length !== last.length || first.some((value, index) => value !== last[index])) {
    context.addIssue({ code: "custom", message: "Polygon rings must be closed." });
  }
});

const polygonCoordinatesSchema = z.array(linearRingSchema).min(1);
const multiPolygonCoordinatesSchema = z.array(polygonCoordinatesSchema).min(1);

export const geoJsonGeometrySchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("Polygon"), coordinates: polygonCoordinatesSchema }).strict(),
  z.object({ type: z.literal("MultiPolygon"), coordinates: multiPolygonCoordinatesSchema }).strict(),
]);

export const geoJsonCentroidSchema = z.tuple([
  z.number().finite().min(-180).max(180),
  z.number().finite().min(-90).max(90),
]);
