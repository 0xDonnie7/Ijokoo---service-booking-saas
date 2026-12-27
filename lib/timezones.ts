export const timezoneOptions = () =>
  Intl.supportedValuesOf("timeZone").map((zone) => ({
    value: zone, label: zone.replaceAll("_", " "),
  }));
