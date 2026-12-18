import { useSurfaceLight } from '../../hooks/use-surface-light'
import dockLens from '../../assets/dock-lens.svg?inline'

export function WorkspaceBackground() {
  useSurfaceLight()
  return (
    <div className="workspace-background" aria-hidden="true">
      <svg width="0" height="0" focusable="false">
        <defs>
          <filter
            id="day-dock-lens"
            x="0"
            y="0"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            <feImage href={dockLens} preserveAspectRatio="none" result="rim" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="rim"
              scale="28"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>
    </div>
  )
}
