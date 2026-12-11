/**
 * The widths /images/shoes/<width>/<path> serves. No imports: this is shared by the image
 * loader (browser) and the route (server), and it is the only thing keeping them in step.
 */
export const PHOTO_WIDTHS = [160, 320, 480, 640, 828, 1200] as const;
