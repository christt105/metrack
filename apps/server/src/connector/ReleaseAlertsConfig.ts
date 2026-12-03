/** When and how often the connector checks the followed titles of every cloud user with a device. */
export interface ReleaseAlertsConfig {
  /** Local hour (Europe/Madrid) before which nothing is checked or sent. */
  notifyFromHour: number;
  /** Time between looks at which titles are due. */
  tickMs: number;
}
