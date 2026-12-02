/**
 * A search pin is a DOM overlay so the organisation logo can sit in the
 * head. A marker image cannot composite a cross-origin logo, and this map
 * has no map id for advanced markers.
 */

/** Unselected pin, in CSS pixels. */
export const PIN_WIDTH_PX = 32;
export const PIN_HEIGHT_PX = 40;

/**
 * Selected pin is half again the previous selected marker (44×55).
 * 44 × 1.5 = 66 and 55 × 1.5 = 82.5.
 */
export const SELECTED_PIN_WIDTH_PX = 66;
export const SELECTED_PIN_HEIGHT_PX = 82.5;

export interface PinAppearance {
  readonly selected: boolean;
  /** Pointer is over this organisation's list card. Same artwork as selected. */
  readonly highlighted: boolean;
  readonly shiftPx: number;
  readonly logoUrl: string | null;
}

export interface OrganizationPin {
  setMap(map: google.maps.Map | null): void;
  setPosition(position: google.maps.LatLng): void;
  setTitle(title: string): void;
  setAppearance(appearance: PinAppearance): void;
  setOnSelect(onSelect: () => void): void;
}

interface PinOptions {
  readonly position: google.maps.LatLng;
  readonly title: string;
  readonly appearance: PinAppearance;
  readonly onSelect: () => void;
}

type PinConstructor = new (options: PinOptions) => OrganizationPin;

let cached: { base: typeof google.maps.OverlayView; Pin: PinConstructor } | null = null;

export function createOrganizationPin(options: PinOptions): OrganizationPin {
  const base = google.maps.OverlayView;
  if (!cached || cached.base !== base) {
    cached = { base, Pin: definePin(base) };
  }
  return new cached.Pin(options);
}

function definePin(base: typeof google.maps.OverlayView): PinConstructor {
  return class OrganizationPinOverlay extends base implements OrganizationPin {
    private position: google.maps.LatLng;
    private title: string;
    private appearance: PinAppearance;
    private onSelect: () => void;
    private button: HTMLButtonElement | null = null;
    private badge: HTMLSpanElement | null = null;

    constructor(options: PinOptions) {
      super();
      this.position = options.position;
      this.title = options.title;
      this.appearance = options.appearance;
      this.onSelect = options.onSelect;
    }

    setPosition(position: google.maps.LatLng): void {
      this.position = position;
      this.draw();
    }

    setTitle(title: string): void {
      this.title = title;
      this.paintLabel();
    }

    setAppearance(appearance: PinAppearance): void {
      this.appearance = appearance;
      this.paint();
      this.draw();
    }

    setOnSelect(onSelect: () => void): void {
      this.onSelect = onSelect;
    }

    override onAdd(): void {
      const panes = this.getPanes();
      if (!panes) {
        return;
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'map-pin';
      button.addEventListener('click', this.handleClick);
      this.button = button;
      this.paint();
      panes.overlayMouseTarget.appendChild(button);
    }

    override draw(): void {
      const button = this.button;
      const projection = this.getProjection();
      if (!button || !projection) {
        return;
      }
      const point = projection.fromLatLngToDivPixel(this.position);
      if (!point) {
        return;
      }
      const shift = this.appearance.shiftPx;
      button.style.left = `${point.x + shift}px`;
      button.style.top = `${point.y}px`;
    }

    override onRemove(): void {
      this.button?.removeEventListener('click', this.handleClick);
      this.button?.remove();
      this.button = null;
      this.badge = null;
    }

    private readonly handleClick = (event: Event): void => {
      event.preventDefault();
      event.stopPropagation();
      this.onSelect();
    };

    private paint(): void {
      const button = this.button;
      if (!button) {
        return;
      }
      const marked = this.appearance.selected || this.appearance.highlighted;
      button.classList.toggle('map-pin--selected', marked);
      button.style.width = `${marked ? SELECTED_PIN_WIDTH_PX : PIN_WIDTH_PX}px`;
      button.style.height = `${marked ? SELECTED_PIN_HEIGHT_PX : PIN_HEIGHT_PX}px`;
      this.paintLabel();
      this.paintLogo(this.appearance.logoUrl);
    }

    private paintLabel(): void {
      const button = this.button;
      if (!button) {
        return;
      }
      button.title = this.title;
      button.setAttribute('aria-label', this.title);
      button.setAttribute('aria-pressed', this.appearance.selected ? 'true' : 'false');
    }

    private paintLogo(logoUrl: string | null): void {
      const button = this.button;
      if (!button) {
        return;
      }
      if (!logoUrl) {
        this.badge?.remove();
        this.badge = null;
        return;
      }
      if (!this.badge) {
        const badge = document.createElement('span');
        badge.className = 'map-pin__badge';
        badge.setAttribute('aria-hidden', 'true');
        const image = document.createElement('img');
        image.className = 'map-pin__logo';
        image.alt = '';
        image.decoding = 'async';
        image.draggable = false;
        image.addEventListener('error', () => {
          badge.remove();
          if (this.badge === badge) {
            this.badge = null;
          }
        });
        badge.append(image);
        button.append(badge);
        this.badge = badge;
      }
      const image = this.badge.querySelector('img');
      if (image && image.getAttribute('src') !== logoUrl) {
        image.src = logoUrl;
      }
    }
  };
}
