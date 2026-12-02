import {
  getMetaPixelAllowedHosts,
  getMetaPixelId,
  isProductionAnalyticsBuild,
} from '@/lib/site-config';

const META_PIXEL_SCRIPT_PATH = '/scripts/init-meta-pixel.js';

export function MetaPixel() {
  const pixelId = getMetaPixelId();
  if (!pixelId || !isProductionAnalyticsBuild(getMetaPixelAllowedHosts())) {
    return null;
  }

  return <script src={META_PIXEL_SCRIPT_PATH} async />;
}
