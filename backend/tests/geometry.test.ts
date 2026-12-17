import { describe, expect, it } from "vitest";
import { geoJsonCentroidSchema, geoJsonGeometrySchema } from "../src/modules/workspace/geometry.schemas.js";

describe("GeoJSON input validation", () => {
  const validPolygon = {
    type: "Polygon",
    coordinates: [[
      [85, 27],
      [85.01, 27],
      [85.01, 27.01],
      [85, 27],
    ]],
  };

  it("accepts a closed polygon with valid longitude and latitude", () => {
    expect(geoJsonGeometrySchema.safeParse(validPolygon).success).toBe(true);
    expect(geoJsonCentroidSchema.safeParse([85.2, 27.7]).success).toBe(true);
  });

  it("rejects unclosed rings and coordinates outside geographic ranges", () => {
    expect(geoJsonGeometrySchema.safeParse({
      type: "Polygon",
      coordinates: [[
        [85, 27],
        [85.01, 27],
        [85.01, 27.01],
        [85.02, 27.02],
      ]],
    }).success).toBe(false);
    expect(geoJsonGeometrySchema.safeParse({
      type: "Polygon",
      coordinates: [[
        [85, 27],
        [181, 27],
        [85.01, 27.01],
        [85, 27],
      ]],
    }).success).toBe(false);
    expect(geoJsonCentroidSchema.safeParse([181, 27]).success).toBe(false);
  });
});
