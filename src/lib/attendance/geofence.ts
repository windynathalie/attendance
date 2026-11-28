export type Coordinates = { latitude: number; longitude: number };

export type LocationValidationInput = {
  point: Coordinates;
  accuracyMeters: number;
  site: Coordinates;
  radiusMeters: number;
  maximumAccuracyMeters: number;
};

export type LocationValidationResult =
  | { valid: true; distanceMeters: number }
  | {
      valid: false;
      reason:
        | "invalid_location_data"
        | "accuracy_exceeded"
        | "outside_geofence";
    };

const EARTH_RADIUS_METERS = 6_371_000;

function isValidCoordinates(value: Coordinates): boolean {
  return (
    Number.isFinite(value.latitude) &&
    value.latitude >= -90 &&
    value.latitude <= 90 &&
    Number.isFinite(value.longitude) &&
    value.longitude >= -180 &&
    value.longitude <= 180
  );
}

export function distanceBetweenMeters(
  first: Coordinates,
  second: Coordinates,
): number {
  if (!isValidCoordinates(first) || !isValidCoordinates(second)) {
    throw new Error("coordinates are invalid");
  }

  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDifference = radians(second.latitude - first.latitude);
  const longitudeDifference = radians(second.longitude - first.longitude);
  const firstLatitude = radians(first.latitude);
  const secondLatitude = radians(second.latitude);
  const haversine =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(firstLatitude) *
      Math.cos(secondLatitude) *
      Math.sin(longitudeDifference / 2) ** 2;
  const centralAngle = 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));

  return EARTH_RADIUS_METERS * centralAngle;
}

export function validateLocation(
  input: LocationValidationInput,
): LocationValidationResult {
  if (
    !isValidCoordinates(input.point) ||
    !isValidCoordinates(input.site) ||
    !Number.isFinite(input.accuracyMeters) ||
    input.accuracyMeters < 0 ||
    !Number.isFinite(input.radiusMeters) ||
    input.radiusMeters <= 0 ||
    !Number.isFinite(input.maximumAccuracyMeters) ||
    input.maximumAccuracyMeters <= 0
  ) {
    return { valid: false, reason: "invalid_location_data" };
  }

  if (input.accuracyMeters > input.maximumAccuracyMeters) {
    return { valid: false, reason: "accuracy_exceeded" };
  }

  const distanceMeters = distanceBetweenMeters(input.point, input.site);
  if (distanceMeters > input.radiusMeters) {
    return { valid: false, reason: "outside_geofence" };
  }

  return { valid: true, distanceMeters };
}
