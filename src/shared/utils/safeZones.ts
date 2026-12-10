export type AspectRatio = '9:16' | '4:5' | '1:1';

export interface SafeZonePadding {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export const getSafeZone = (ratio: AspectRatio, width: number, height: number): SafeZonePadding => {
  switch (ratio) {
    case '9:16':
      // TikTok/Reels HUD safe area (avoid right buttons & bottom caption/audio)
      return {
        top: Math.round(height * 0.08),    // Above iOS camera punch / notch
        bottom: Math.round(height * 0.20), // Above comment/caption/dock
        left: Math.round(width * 0.07),
        right: Math.round(width * 0.16),   // Clear right-side like/share buttons
      };
    case '4:5':
      // Instagram Feed Portrait safe area
      return {
        top: Math.round(height * 0.05),
        bottom: Math.round(height * 0.08),
        left: Math.round(width * 0.06),
        right: Math.round(width * 0.06),
      };
    case '1:1':
      // Square Feed standard safe area
      return {
        top: Math.round(height * 0.06),
        bottom: Math.round(height * 0.06),
        left: Math.round(width * 0.06),
        right: Math.round(width * 0.06),
      };
  }
};
