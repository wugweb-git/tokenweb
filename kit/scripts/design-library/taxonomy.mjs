// TOKEN TAXONOMY: the single place that defines every token type.
// Collection > group, like Figma variable collections and groups.
//
// To add a token type: add a group to a collection (or a new collection).
//   id     unique within the collection; the token category becomes `<collection>.<group>`
//   title  label in the report
//   name   regex tested against the token name (lower-case, without -- $ @ prefixes)
//   value  optional regex tested against the resolved value, used when no name rule matched
//   dtcg   optional list of DTCG $type values that map here
//   props  CSS properties that should use this group (drives hardcoded-value suggestions)
//   strip  words removed from the token's group path because the group already says them
//   doc    one line shown at the top of the group
// Rules are tested in the order written: put specific groups before general ones.

export const COLLECTIONS = [
  {
    id: 'color', title: 'Color', doc: 'Raw palette, then roles. Components should use role groups, never the palette.',
    groups: [
      { id: 'shadow', title: 'Shadow colour', name: /shadow|elevation/, strip: ['shadow', 'color'] },
      { id: 'focus', title: 'Focus', name: /(^|[-.])(focus|ring)([-.]|$)(?!.*(width|offset|size))/, value: null, strip: ['focus', 'ring', 'color'], doc: 'Focus ring and outline colours.' },
      { id: 'border', title: 'Border & divider', name: /(^|[-.])(border|divider|separator|stroke|outline|input)([-.]|$)(?!.*(width|radius|style))/, strip: ['border', 'color'], props: ['border-color', 'outline-color'] },
      { id: 'text', title: 'Text & foreground', name: /(^|[-.])(text|fg|foreground|ink|on|heading|body|caption|link|placeholder)([-.]|$)(?!.*(size|height|weight|spacing|family|transform|decoration))/, strip: ['text', 'fg', 'foreground', 'color'], props: ['color'] },
      { id: 'icon', title: 'Icon', name: /(^|[-.])icon([-.]|$)(?!.*(size|width|height))/, strip: ['icon', 'color'], props: ['fill', 'stroke'] },
      { id: 'background', title: 'Background & surface', name: /(^|[-.])(bg|background|surface|canvas|card|popover|panel|layer|sidebar|elevated|page|backdrop-color)([-.]|$)(?!.*(width|padding|radius|blur))/, strip: ['bg', 'background', 'color'], props: ['background', 'background-color'] },
      { id: 'overlay', title: 'Overlay & scrim', name: /(^|[-.])(overlay|scrim|backdrop|shade)([-.]|$)(?!.*blur)/, strip: ['overlay'] },
      { id: 'status', title: 'Status & feedback', name: /(^|[-.])(success|positive|warning|caution|danger|error|destructive|negative|critical|info|notice|attention)([-.]|$)/, strip: ['status', 'feedback'] },
      { id: 'action', title: 'Action & brand', name: /(^|[-.])(primary|secondary|tertiary|accent|brand|action|interactive|cta|highlight|selected|muted|subtle|disabled)([-.]|$)/, strip: ['action'] },
      { id: 'chart', title: 'Data visualisation', name: /(^|[-.])(chart|data|viz|series|categorical|sequential|diverging)([-.]|$)/, strip: ['chart'] },
      { id: 'gradient', title: 'Gradient', name: /gradient/, value: /^(repeating-)?(linear|radial|conic)-gradient\(/, dtcg: ['gradient'], strip: ['gradient'] },
      { id: 'palette', title: 'Palette (primitives)', name: /(^|[-.])(colou?rs?|palette|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|grey|zinc|neutral|stone|black|white|alpha)([-.]|$)/, value: COLOR_VALUE(), dtcg: ['color'], strip: ['color', 'colors', 'colour', 'palette'] },
    ],
  },
  {
    id: 'spacing', title: 'Spacing', doc: 'Every distance between or inside elements.',
    groups: [
      { id: 'padding-x', title: 'Padding: horizontal', name: /(padding|inset|pad|squish)[-.]?(x|inline|horizontal|h)([-.]|$)|(^|[-.])px([-.]|$)/, strip: ['padding', 'inset', 'x', 'inline'], props: ['padding-left', 'padding-right', 'padding-inline', 'padding-inline-start', 'padding-inline-end'] },
      { id: 'padding-y', title: 'Padding: vertical', name: /(padding|inset|pad)[-.]?(y|block|vertical|v)([-.]|$)|(^|[-.])py([-.]|$)/, strip: ['padding', 'inset', 'y', 'block'], props: ['padding-top', 'padding-bottom', 'padding-block', 'padding-block-start', 'padding-block-end'] },
      { id: 'padding', title: 'Padding (inset)', name: /(^|[-.])(padding|inset-squish|inset-stretch|squish|pad|inset)([-.]|$)(?!.*(top|left|right|bottom|shadow))/, strip: ['padding', 'inset', 'pad', 'space', 'spacing'], props: ['padding'] },
      { id: 'margin', title: 'Margin & offset', name: /(^|[-.])(margin|offset|outset|mt|mb|ml|mr|mx|my)([-.]|$)/, strip: ['margin', 'offset', 'space', 'spacing'], props: ['margin', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right', 'margin-inline', 'margin-block', 'margin-inline-start', 'margin-inline-end', 'margin-block-start', 'margin-block-end'] },
      { id: 'gutter', title: 'Gutter', name: /gutter/, strip: ['gutter', 'grid', 'width'], props: ['column-gap'] },
      { id: 'gap-row', title: 'Gap: row / stack', name: /(row[-.]?gap|gap[-.]?(y|row)|stack|vertical[-.]?rhythm|flow)([-.]|$)/, strip: ['gap', 'row', 'stack', 'space', 'spacing'], props: ['row-gap'] },
      { id: 'gap-column', title: 'Gap: column / inline', name: /(column[-.]?gap|gap[-.]?(x|col|column)|inline[-.]?(space|gap)|cluster)([-.]|$)/, strip: ['gap', 'column', 'inline', 'space', 'spacing'], props: ['column-gap'] },
      { id: 'gap', title: 'Gap', name: /(^|[-.])(gap|between|separation)([-.]|$)/, strip: ['gap', 'space', 'spacing'], props: ['gap'] },
      { id: 'section', title: 'Section & layout spacing', name: /(section|page|layout|region|block)[-.]?(space|spacing|padding|gap|margin)|(space|spacing)[-.]?(section|page|layout)/, strip: ['space', 'spacing', 'section'] },
      { id: 'position', title: 'Position inset (top / left …)', name: /(^|[-.])(top|left|right|bottom|inset-(block|inline)|start|end)([-.]|$)/, strip: ['inset'], props: ['top', 'left', 'right', 'bottom', 'inset', 'inset-inline', 'inset-block'] },
      { id: 'scale', title: 'Scale (primitives)', name: /(^|[-.])(space|spacing|spacer|spacers|size-unit|unit|grid-unit|baseline)([-.]|$)|^(\d+(\.\d+)?|px)$/, strip: ['space', 'spacing', 'spacer', 'spacers', 'scale'], props: [] },
    ],
  },
  {
    id: 'radius', title: 'Corner radius', doc: 'Rounding of corners: scale, per-corner, shapes and component roles.',
    groups: [
      { id: 'corner-top-left', title: 'Corner: top-left / start-start', name: /(radius|rounded|corner)[-.]?(top[-.]?left|tl|start[-.]?start|ss)([-.]|$)|(top[-.]?left|tl)[-.]?(radius|corner)/, strip: ['radius', 'rounded', 'corner', 'border', 'top', 'left', 'tl'], props: ['border-top-left-radius', 'border-start-start-radius'] },
      { id: 'corner-top-right', title: 'Corner: top-right / start-end', name: /(radius|rounded|corner)[-.]?(top[-.]?right|tr|start[-.]?end|se)([-.]|$)|(top[-.]?right|tr)[-.]?(radius|corner)/, strip: ['radius', 'rounded', 'corner', 'border', 'top', 'right', 'tr'], props: ['border-top-right-radius', 'border-start-end-radius'] },
      { id: 'corner-bottom-right', title: 'Corner: bottom-right / end-end', name: /(radius|rounded|corner)[-.]?(bottom[-.]?right|br|end[-.]?end|ee)([-.]|$)|(bottom[-.]?right|br)[-.]?(radius|corner)/, strip: ['radius', 'rounded', 'corner', 'border', 'bottom', 'right', 'br'], props: ['border-bottom-right-radius', 'border-end-end-radius'] },
      { id: 'corner-bottom-left', title: 'Corner: bottom-left / end-start', name: /(radius|rounded|corner)[-.]?(bottom[-.]?left|bl|end[-.]?start|es)([-.]|$)|(bottom[-.]?left|bl)[-.]?(radius|corner)/, strip: ['radius', 'rounded', 'corner', 'border', 'bottom', 'left', 'bl'], props: ['border-bottom-left-radius', 'border-end-start-radius'] },
      { id: 'side', title: 'Side (top / bottom / start / end)', name: /(radius|rounded)[-.]?(t|b|l|r|s|e|top|bottom|left|right|start|end)([-.]|$)/, strip: ['radius', 'rounded'] },
      { id: 'shape', title: 'Shape (pill / full / circle)', name: /(radius|rounded|corner)[-.]?(pill|full|round|circle|none|max)|(pill|circle)/, value: /^(9999|999|50%|100%|50rem|100vmax|62rem)/, strip: ['radius', 'rounded', 'corner', 'border'] },
      { id: 'role', title: 'Role (control / card / dialog …)', stripExtra: true, name: /(radius|rounded|corner)[-.]?(control|button|btn|input|field|card|dialog|modal|popover|menu|tooltip|badge|chip|tag|avatar|image|surface|container|sheet)|(control|button|btn|input|field|card|dialog|modal|popover|menu|tooltip|badge|chip|tag|avatar|image|surface|container|sheet)[-.]?(radius|rounded|corner)/, strip: ['radius', 'rounded', 'corner'], props: [] },
      { id: 'scale', title: 'Scale', name: /(radius|rounded|corner|curve|roundness)/, dtcg: [], strip: ['radius', 'rounded', 'corner', 'border'], props: ['border-radius'] },
    ],
  },
  {
    id: 'border', title: 'Border', doc: 'Stroke width and style. Border colours live in Color › Border.',
    groups: [
      { id: 'width', title: 'Width', name: /(border|stroke|outline|divider|hairline)[-.]?(width|size|thickness|w)|(^|[-.])(hairline|thin|thick)([-.]|$)|^border[-.]?\d/, strip: ['border', 'width', 'stroke'], props: ['border-width', 'border-top-width', 'border-bottom-width', 'border-left-width', 'border-right-width', 'outline-width'] },
      { id: 'style', title: 'Style', name: /(border|stroke|outline)[-.]?style/, value: /^(solid|dashed|dotted|double|groove|ridge|inset|outset|none|hidden)$/, dtcg: ['strokeStyle'], strip: ['border', 'style'], props: ['border-style', 'outline-style'] },
      { id: 'composite', title: 'Composite border', name: /^border$|(^|[-.])border([-.]|$)/, dtcg: ['border'], strip: ['border'], props: ['border', 'border-top', 'border-bottom', 'border-left', 'border-right', 'outline'] },
    ],
  },
  {
    id: 'sizing', title: 'Sizing', doc: 'Fixed dimensions: controls, icons, avatars, widths and heights.',
    groups: [
      { id: 'avatar', title: 'Avatar size', name: /avatar/, strip: ['avatar', 'size'] },
      { id: 'control', title: 'Control height (button / input)', name: /(control|button|btn|input|field|select|toggle)[-.]?(height|size|h|min)|(height|size)[-.]?(control|button|input|field)/, strip: ['height', 'size'] },
      { id: 'width', title: 'Width', name: /(^|[-.])(width|w|min-width|max-width|measure)([-.]|$)/, strip: ['width'], props: ['width', 'min-width', 'max-width', 'inline-size', 'min-inline-size', 'max-inline-size'] },
      { id: 'height', title: 'Height', name: /(^|[-.])(height|h|min-height|max-height)([-.]|$)/, strip: ['height'], props: ['height', 'min-height', 'max-height', 'block-size', 'min-block-size', 'max-block-size'] },
      { id: 'size', title: 'Size (square)', name: /(^|[-.])(size|sizing|dimension|square)([-.]|$)/, strip: ['size', 'sizing'], props: ['size'] },
    ],
  },
  {
    id: 'layout', title: 'Layout', doc: 'Breakpoints, containers, grid, aspect ratios and stacking order.',
    groups: [
      { id: 'breakpoint', title: 'Breakpoint', name: /breakpoint|(^|[-.])screens?([-.]|$)|^bp[-.]|(^|[-.])(mq|media)([-.]|$)/, strip: ['breakpoint', 'screens', 'screen', 'bp'] },
      { id: 'container', title: 'Container width', name: /container|content[-.]?width|max[-.]?content|wrapper|page[-.]?width|readable/, strip: ['container', 'width', 'max'] },
      { id: 'grid', title: 'Grid (columns / rows)', name: /(^|[-.])(grid|columns?|cols|rows|span)([-.]|$)/, strip: ['grid'], props: ['grid-template-columns', 'grid-template-rows'] },
      { id: 'aspect', title: 'Aspect ratio', name: /aspect|ratio/, value: /^\d+(\.\d+)?\s*\/\s*\d+(\.\d+)?$/, strip: ['aspect', 'ratio'], props: ['aspect-ratio'] },
      { id: 'zIndex', title: 'Z-index (stacking)', name: /(^|[-.])(z|z-?index|layer|stack-order|elevation-z)([-.]|$)/, value: null, strip: ['z', 'zindex', 'index', 'layer'], props: ['z-index'] },
    ],
  },
  {
    id: 'typography', title: 'Typography', doc: 'Type scale, families, weights, rhythm and text treatment.',
    groups: [
      { id: 'lineHeight', title: 'Line height', name: /line[-.]?height|leading|(--line-height$)/, strip: ['line', 'height', 'leading', 'font'], props: ['line-height'] },
      { id: 'letterSpacing', title: 'Letter spacing', name: /letter[-.]?spacing|tracking|kerning/, strip: ['letter', 'spacing', 'tracking', 'font'], props: ['letter-spacing'] },
      { id: 'paragraphSpacing', title: 'Paragraph spacing', name: /paragraph[-.]?(spacing|space|gap)|text[-.]?flow/, strip: ['paragraph', 'spacing'] },
      { id: 'fontWeight', title: 'Font weight', name: /weight|(^|[-.])(thin|light|regular|medium|semibold|bold|extrabold|black)$/, dtcg: ['fontWeight'], strip: ['font', 'weight'], props: ['font-weight'] },
      { id: 'fontFamily', title: 'Font family', name: /family|typeface|(^|[-.])font[-.]?(sans|serif|mono|display|body|heading|ui|code|brand)([-.]|$)|^font$/, dtcg: ['fontFamily'], strip: ['font', 'family'], props: ['font-family'] },
      { id: 'textCase', title: 'Text case', name: /text[-.]?(case|transform)|uppercase|capitali/, value: /^(uppercase|lowercase|capitalize|none)$/, strip: ['text', 'case', 'transform'], props: ['text-transform'] },
      { id: 'textDecoration', title: 'Text decoration', name: /decoration|underline/, strip: ['text', 'decoration'], props: ['text-decoration', 'text-decoration-thickness', 'text-underline-offset'] },
      { id: 'composite', title: 'Text style (composite)', name: /^(type|typography|text[-.]?style|font)[-.](display|heading|title|body|label|caption|overline|code)/, dtcg: ['typography'], strip: ['type', 'typography'] },
      { id: 'fontSize', title: 'Font size', name: /font[-.]?size|text[-.]?size|(^|[-.])fs([-.]|$)|^text[-.]|^(h[1-6]|display|headline|heading|title|subtitle|body|lead|caption|overline|label|small)([-.](size|\d|xs|sm|md|lg|xl|\dxl))?$/, strip: ['font', 'size', 'text', 'fs'], props: ['font-size'] },
    ],
  },
  {
    id: 'elevation', title: 'Elevation', doc: 'Shadows. Pair each level with its surface colour and z-index.',
    groups: [
      { id: 'insetShadow', title: 'Inset shadow', name: /inset[-.]?shadow/, strip: ['inset', 'shadow'] },
      { id: 'dropShadow', title: 'Drop shadow (filter)', name: /drop[-.]?shadow/, strip: ['drop', 'shadow'], props: ['filter'] },
      { id: 'textShadow', title: 'Text shadow', name: /text[-.]?shadow/, strip: ['text', 'shadow'], props: ['text-shadow'] },
      { id: 'shadow', title: 'Box shadow', name: /shadow|elevation|depth/, dtcg: ['shadow'], strip: ['shadow', 'elevation', 'box'], props: ['box-shadow'] },
    ],
  },
  {
    id: 'opacity', title: 'Opacity', doc: 'Transparency levels, including disabled and overlay.',
    groups: [
      { id: 'stateLayer', title: 'State layer (hover / pressed / focus / drag)', name: /(state[-.]?layer|(hover|pressed|press|active|focus|drag|dragged|selected)[-.]?(opacity|alpha))|(opacity|alpha)[-.]?(hover|pressed|press|active|focus|drag|dragged|selected)/, strip: ['opacity', 'alpha', 'state', 'layer'] },
      { id: 'disabled', title: 'Disabled', name: /(disabled|inactive)[-.]?(opacity|alpha)|(opacity|alpha)[-.]?(disabled|inactive)/, strip: ['opacity', 'alpha', 'disabled'] },
      { id: 'overlay', title: 'Overlay & scrim', name: /(overlay|scrim|backdrop|shade)[-.]?(opacity|alpha)|(opacity|alpha)[-.]?(overlay|scrim|backdrop)/, strip: ['opacity', 'alpha'] },
      { id: 'scale', title: 'Scale', name: /opacity|alpha|transparency/, strip: ['opacity', 'alpha'], props: ['opacity', 'fill-opacity', 'stroke-opacity'] },
    ],
  },
  {
    id: 'motion', title: 'Motion', doc: 'Durations, delays, easings, transitions, animations and springs.',
    groups: [
      { id: 'stagger', title: 'Stagger', name: /stagger/, strip: ['stagger', 'motion'] },
      { id: 'delay', title: 'Delay', name: /delay/, strip: ['delay', 'motion'], props: ['transition-delay', 'animation-delay'] },
      { id: 'duration', title: 'Duration', name: /duration|(^|[-.])(speed|time|timing)(?![-.]function)([-.]|$)/, value: /^-?[\d.]+m?s$/, dtcg: ['duration'], strip: ['duration', 'motion', 'speed'], props: ['transition-duration', 'animation-duration'] },
      { id: 'easing', title: 'Easing', name: /(^|[-.])(ease|easing|curve|bezier|timing-function)/, value: /^(cubic-bezier|steps|linear\(|ease)/, dtcg: ['cubicBezier'], strip: ['ease', 'easing', 'motion', 'curve'], props: ['transition-timing-function', 'animation-timing-function'] },
      { id: 'spring', title: 'Spring', name: /spring|stiffness|damping|mass|bounce/, strip: ['spring', 'motion'] },
      { id: 'iteration', title: 'Iteration count', name: /iteration|repeat|loop[-.]?count/, strip: ['iteration', 'count'], props: ['animation-iteration-count'] },
      { id: 'fillDirection', title: 'Fill mode & direction', name: /fill[-.]?mode|direction|play[-.]?state/, value: /^(forwards|backwards|both|alternate|alternate-reverse|reverse|normal|paused|running)$/, strip: ['animation'], props: ['animation-fill-mode', 'animation-direction', 'animation-play-state'] },
      { id: 'timeline', title: 'Scroll-driven timeline & range', name: /timeline|view[-.]?range|animation[-.]?range|scroll[-.]?driven/, strip: ['timeline', 'animation'], props: ['animation-timeline', 'animation-range', 'scroll-timeline', 'view-timeline', 'timeline-scope'] },
      { id: 'transition', title: 'Transition', name: /transition/, dtcg: ['transition'], strip: ['transition', 'motion'], props: ['transition'] },
      { id: 'animation', title: 'Animation', name: /animation|animate|keyframe|(^|[-.])motion([-.]|$)/, strip: ['animation', 'animate', 'motion'], props: ['animation'] },
    ],
  },
  {
    id: 'effects', title: 'Effects', doc: 'Blur, backdrop, filters and 3D perspective.',
    groups: [
      { id: 'backdropBlur', title: 'Backdrop blur', name: /backdrop[-.]?blur|frost|glass/, strip: ['backdrop', 'blur'], props: ['backdrop-filter'] },
      { id: 'blur', title: 'Blur', name: /blur/, value: /^blur\(/, strip: ['blur'], props: ['filter'] },
      { id: 'filter', title: 'Filter', name: /filter|brightness|saturate|grayscale|contrast/, strip: ['filter'] },
      { id: 'clipMask', title: 'Clip & mask', name: /clip|mask/, strip: ['clip', 'mask'], props: ['clip-path', 'mask', 'mask-image'] },
    ],
  },
  {
    id: 'icon', title: 'Icons', doc: 'Icon size, stroke, style, spacing next to labels, icon buttons, and how icons move and react.',
    groups: [
      { id: 'strokeWidth', title: 'Stroke width', name: /icon[-.]?stroke|stroke[-.]?(width|weight)[-.]?icon|(^|[-.])icon.*stroke/, strip: ['icon', 'stroke', 'width'] },
      { id: 'style', title: 'Style & weight (outline / filled …)', name: /icon[-.]?(style|weight|variant|type|family|set|library|fill|grade|optical)/, value: /^(outline|outlined|filled|solid|duotone|regular|bold|thin|light|sharp|rounded|two-tone|mini|micro)$/, strip: ['icon', 'style'] },
      { id: 'gap', title: 'Gap to label', name: /icon[-.]?(gap|spacing|offset|margin|space)|(gap|space)[-.]?icon/, strip: ['icon', 'gap'] },
      { id: 'button', title: 'Icon button (size / padding)', name: /icon[-.]?(button|btn)|(button|btn)[-.]?icon/, strip: ['icon', 'button', 'btn'] },
      { id: 'motion', title: 'Icon motion', name: /icon[-.]?(rotate|rotation|spin|duration|transition|ease|motion|animation|delay|flip)|(rotate|spin|flip)[-.]?icon/, strip: ['icon'] },
      { id: 'effect', title: 'Icon effects', name: /icon[-.]?(opacity|shadow|hover|scale|filter|blur|glow|alpha)/, strip: ['icon'] },
      { id: 'grid', title: 'Icon grid & viewBox', name: /icon[-.]?(grid|viewbox|canvas|keyline|live[-.]?area|padding)/, strip: ['icon'] },
      { id: 'size', title: 'Icon size', valueGuard: /^(-?[\d.]+(px|rem|em)?$|var\(|clamp|calc|min\(|max\()/, name: /(^|[-.])icons?([-.]|$)/, strip: ['icon', 'icons', 'size'] },
    ],
  },
  {
    id: 'blend', title: 'Blending', doc: 'How layers mix: blend modes and isolation. Transparency itself lives in Opacity.',
    groups: [
      { id: 'backgroundBlend', title: 'Background blend mode', name: /(background|bg)[-.]?blend/, strip: ['background', 'bg', 'blend', 'mode'], props: ['background-blend-mode'] },
      { id: 'mixBlend', title: 'Mix blend mode', name: /(mix[-.]?)?blend(?![-.]?(background|bg))|blend[-.]?mode/, value: /^(multiply|screen|overlay|darken|lighten|color-dodge|color-burn|hard-light|soft-light|difference|exclusion|hue|saturation|color|luminosity|plus-lighter|plus-darker)$/, strip: ['blend', 'mix', 'mode'], props: ['mix-blend-mode'] },
      { id: 'isolation', title: 'Isolation', name: /isolation|isolate/, value: /^isolate$/, strip: ['isolation'], props: ['isolation'] },
    ],
  },
  {
    id: 'transform', title: 'Transform & scaling', doc: 'Scale factors, rotation, translation, origin, perspective and type-scale ratios.',
    groups: [
      { id: 'scaleRatio', title: 'Scale ratio (type / space scale)', name: /(type|font|space|size|modular)[-.]?(scale[-.]?)?ratio|modular[-.]?scale|scale[-.]?(ratio|factor|step|base)/, strip: ['scale', 'ratio'] },
      { id: 'scale', title: 'Scale', name: /(^|[-.])(scale|zoom|grow|shrink|press[-.]?scale|hover[-.]?scale)([-.]|$)/, value: /^scale\(/, strip: ['scale'], props: ['scale', 'zoom'] },
      { id: 'rotate', title: 'Rotate', name: /rotat|spin|angle/, value: /^-?[\d.]+(deg|turn|rad|grad)$|^rotate\(/, strip: ['rotate', 'rotation'], props: ['rotate'] },
      { id: 'translate', title: 'Translate & offset', name: /translate|shift|nudge|slide[-.]?(distance|offset)|lift/, value: /^translate/, strip: ['translate'], props: ['translate'] },
      { id: 'skew', title: 'Skew', name: /skew/, strip: ['skew'] },
      { id: 'origin', title: 'Transform origin', name: /origin/, strip: ['origin', 'transform'], props: ['transform-origin', 'perspective-origin'] },
      { id: 'perspective', title: 'Perspective', name: /perspective/, strip: ['perspective'], props: ['perspective'] },
      { id: 'composite', title: 'Transform (composite)', name: /transform/, strip: ['transform'], props: ['transform'] },
    ],
  },
  {
    id: 'scroll', title: 'Scroll', doc: 'Scroll behaviour, snap points, scroll padding and margin, scrollbars and overscroll.',
    groups: [
      { id: 'padding', title: 'Scroll padding (sticky offset)', name: /scroll[-.]?padding|scroll[-.]?offset|anchor[-.]?offset|header[-.]?offset/, strip: ['scroll', 'padding'], props: ['scroll-padding', 'scroll-padding-top', 'scroll-padding-inline', 'scroll-padding-block'] },
      { id: 'margin', title: 'Scroll margin', name: /scroll[-.]?margin/, strip: ['scroll', 'margin'], props: ['scroll-margin', 'scroll-margin-top', 'scroll-margin-block', 'scroll-margin-inline'] },
      { id: 'snap', title: 'Snap', name: /snap/, value: /^(x|y|both|block|inline)\s+(mandatory|proximity)$|^(start|end|center)$/, strip: ['scroll', 'snap'], props: ['scroll-snap-type', 'scroll-snap-align', 'scroll-snap-stop'] },
      { id: 'behavior', title: 'Behaviour', name: /scroll[-.]?behaviou?r|smooth[-.]?scroll/, value: /^(smooth|auto|instant)$/, strip: ['scroll', 'behavior', 'behaviour'], props: ['scroll-behavior'] },
      { id: 'scrollbar', title: 'Scrollbar', name: /scrollbar/, strip: ['scrollbar'], props: ['scrollbar-width', 'scrollbar-color', 'scrollbar-gutter'] },
      { id: 'overscroll', title: 'Overscroll', name: /overscroll/, value: /^(contain|none|auto)$/, strip: ['overscroll'], props: ['overscroll-behavior', 'overscroll-behavior-x', 'overscroll-behavior-y'] },
      { id: 'distance', title: 'Scroll distance & thresholds', name: /scroll[-.]?(distance|threshold|trigger|start|end|offset)|(reveal|parallax)[-.]?(offset|distance|speed)|parallax/, strip: ['scroll'] },
    ],
  },
  {
    id: 'time', title: 'Time-bound', doc: 'Durations that are not animation: timeouts, delays before showing, auto-dismiss, debounce, polling.',
    groups: [
      { id: 'dismiss', title: 'Auto-dismiss (toast / snackbar)', name: /(toast|snackbar|notification|alert|banner)[-.]?(duration|timeout|time|dismiss|lifetime)|auto[-.]?(dismiss|hide|close)/, strip: ['duration', 'timeout'] },
      { id: 'showDelay', title: 'Show / hide delay (tooltip / menu)', name: /(tooltip|popover|menu|hover[-.]?card|hover[-.]?intent)[-.]?(delay|open|close|show|hide)|(open|close|show|hide)[-.]?delay/, strip: ['delay'] },
      { id: 'debounce', title: 'Debounce & throttle', name: /debounce|throttle/, strip: ['debounce', 'throttle'] },
      { id: 'timeout', title: 'Timeout & session', name: /timeout|ttl|expir|session|idle|keep[-.]?alive|long[-.]?press|hold/, strip: ['timeout'] },
      { id: 'interval', title: 'Interval & polling', name: /interval|poll|refresh[-.]?rate|autoplay|carousel[-.]?(speed|duration)|tick/, strip: ['interval'] },
    ],
  },
  {
    id: 'accessibility', title: 'Accessibility', doc: 'Values that keep the interface usable: focus, target size, contrast floors, text scaling, reduced motion, forced colours.',
    groups: [
      { id: 'focusRing', title: 'Focus ring (width / offset / style)', name: /(focus|ring|outline)[-.]?(width|offset|size|thickness|inset|style)/, strip: ['focus', 'ring', 'outline'], props: ['outline-offset', 'outline-width', 'outline-style'] },
      { id: 'targetSize', title: 'Target size', name: /(touch|tap|hit|click|pointer)[-.]?(target|area|size)|min[-.]?target|target[-.]?size|a11y[-.]?target/, strip: ['target', 'size'] },
      { id: 'contrast', title: 'Contrast floors', name: /contrast[-.]?(ratio|min|aa|aaa)|min[-.]?contrast|(aa|aaa)[-.]?(ratio|contrast)/, strip: ['contrast', 'ratio'] },
      { id: 'textScaling', title: 'Text scaling & minimum size', name: /min[-.]?font|font[-.]?(scale|zoom|min)|text[-.]?(scale|zoom)|root[-.]?font|base[-.]?font[-.]?size|user[-.]?font|dynamic[-.]?type/, strip: ['font', 'text', 'scale'] },
      { id: 'readability', title: 'Readability (line length / measure)', name: /measure|line[-.]?length|max[-.]?ch|readable[-.]?width|reading[-.]?width/, value: /^\d+ch$/, strip: ['measure'] },
      { id: 'reducedMotion', title: 'Reduced motion', name: /reduced[-.]?motion|motion[-.]?(reduce|safe|off)|no[-.]?motion|prefers[-.]?motion/, strip: ['reduced', 'motion'] },
      { id: 'forcedColors', title: 'Forced / system colours', name: /forced|high[-.]?contrast|system[-.]?colou?r|(^|[-.])(canvas|canvastext|highlight|buttonface|buttontext|linktext|graytext)([-.]|$)/, value: /^(Canvas|CanvasText|Highlight|HighlightText|ButtonFace|ButtonText|LinkText|GrayText|Field|FieldText|Mark|MarkText|AccentColor|AccentColorText)$/, strip: ['forced', 'colors'] },
      { id: 'srOnly', title: 'Visually hidden / screen reader', name: /sr[-.]?only|visually[-.]?hidden|screen[-.]?reader|assistive/, strip: [] },
      { id: 'colorScheme', title: 'Colour scheme', name: /color[-.]?scheme|colou?r[-.]?mode/, value: /^(light|dark|light dark|dark light|only light|only dark|normal)$/, strip: [], props: ['color-scheme', 'forced-color-adjust'] },
    ],
  },
  {
    id: 'interaction', title: 'Interaction', doc: 'Cursors, density, selection and pointer behaviour.',
    groups: [
      { id: 'cursor', title: 'Cursor', name: /cursor/, strip: ['cursor'], props: ['cursor'] },
      { id: 'density', title: 'Density', name: /density|compact|comfortable|spacious/, strip: ['density'] },
      { id: 'pointer', title: 'Pointer, touch & selection', name: /pointer[-.]?events|touch[-.]?action|user[-.]?select|tap[-.]?highlight|caret/, strip: [], props: ['pointer-events', 'touch-action', 'user-select', '-webkit-tap-highlight-color'] },
    ],
  },
  {
    id: 'content', title: 'Content & strings', doc: 'String values: labels, content, quotes, icon names, asset URLs, font features.',
    groups: [
      { id: 'fontFeatures', title: 'Font features & variations', name: /font[-.]?(feature|variation|settings)|(^|[-.])(ligatures|numeric|tabular|ss\d\d|opsz|wght)([-.]|$)/, strip: ['font'], props: ['font-feature-settings', 'font-variation-settings', 'font-variant-numeric', 'font-variant-ligatures'] },
      { id: 'icon', title: 'Icon name / glyph', name: /(^|[-.])(icon|glyph|symbol|emoji)[-.]?(name|glyph|char|content)?([-.]|$)/, value: /^["'][^"']{1,3}["']$/, strip: ['icon'] },
      { id: 'asset', title: 'Asset & image URL', name: /(image|img|logo|bg[-.]?image|illustration|asset|pattern|noise|texture|url)/, value: /^url\(/, strip: ['image', 'url'], props: ['background-image', 'mask-image', 'list-style-image'] },
      { id: 'quotes', title: 'Quotes & counters', name: /quotes?|counter|list[-.]?style|bullet|marker/, strip: [], props: ['quotes', 'list-style-type', 'counter-reset', 'counter-increment'] },
      { id: 'string', title: 'Text & labels', name: /(label|content|text[-.]?content|copy|placeholder|separator|ellipsis|prefix|suffix|locale|lang)/, value: /^["'].*["']$/, strip: [], props: ['content'] },
    ],
  },
  { id: 'config', title: 'Config flags', doc: 'Build switches such as $enable-shadows. Not design values.', groups: [{ id: 'flag', title: 'Flags & maps', name: /$^/ }] },
  { id: 'other', title: 'Other', doc: 'Values the taxonomy could not place. Add a rule or an override for them.', groups: [{ id: 'misc', title: 'Unclassified', name: /$^/ }] },
];

function COLOR_VALUE() { return /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(.*\)|transparent|currentcolor)$/i; }

/* ---- derived lookups (no need to edit below) ---- */
export const GROUPS = COLLECTIONS.flatMap((c) => c.groups.map((g) => ({ ...g, collection: c.id, category: `${c.id}.${g.id}` })));
export const GROUP_BY_CAT = new Map(GROUPS.map((g) => [g.category, g]));
export const collectionOf = (cat) => String(cat || 'other').split('.')[0];
const DTCG_TO_CAT = new Map([['fontFeatures', 'content.fontFeatures']]); for (const g of GROUPS) for (const d of g.dtcg || []) if (!DTCG_TO_CAT.has(d)) DTCG_TO_CAT.set(d, g.category);
export const PROP_TO_CAT = new Map(); for (const g of GROUPS) for (const p of g.props || []) if (!PROP_TO_CAT.has(p)) PROP_TO_CAT.set(p, g.category);
for (const [p, c] of Object.entries({ transform: 'transform.composite', 'animation-name': 'motion.animation', 'text-shadow': 'elevation.textShadow', 'outline-color': 'color.focus', background: 'color.background', 'background-color': 'color.background', color: 'color.text', 'border-color': 'color.border', 'outline-color': 'color.focus', fill: 'color.icon', stroke: 'color.icon', 'caret-color': 'color.text', 'accent-color': 'color.action', 'text-decoration-color': 'color.text', 'column-gap': 'spacing.gap-column' })) PROP_TO_CAT.set(p, c);

const COLOR_RE = COLOR_VALUE();
const RAW_HSL = /^\d+(\.\d+)?(deg)?\s+\d+(\.\d+)?%\s+\d+(\.\d+)?%(\s*\/\s*[\d.%]+)?$/;
// Tailwind v4 @theme namespaces and other fixed prefixes win over name heuristics.
const NAMESPACES = [
  [/^colou?r[-.]?(scheme|mode)/, 'accessibility.colorScheme'], [/^colou?r[-.]?(scheme|mode)/, 'accessibility.colorScheme'], [/^color[-.]/, null], [/^text[-.].+[-.][-.]?line[-.]height$/, 'typography.lineHeight'], [/^text[-.].+[-.][-.]?letter[-.]spacing$/, 'typography.letterSpacing'], [/^text[-.].+[-.][-.]?font[-.]weight$/, 'typography.fontWeight'],
  [/^font[-.]?(feature|variation|variant)/, 'content.fontFeatures'], [/^text[-.]?(transform|case)/, 'typography.textCase'], [/^text[-.]?(decoration|underline)/, 'typography.textDecoration'], [/^text[-.]?shadow/, 'elevation.textShadow'], [/^text[-.]?(wrap|align|indent|overflow)/, null], [/^text[-.]/, 'typography.fontSize'], [/^font[-.]?size/, 'typography.fontSize'], [/^font[-.]?weight/, 'typography.fontWeight'], [/^font[-.]?family/, 'typography.fontFamily'], [/^line[-.]?height/, 'typography.lineHeight'], [/^letter[-.]?spacing/, 'typography.letterSpacing'], [/^font[-.]/, 'typography.fontFamily'], [/^tracking[-.]/, 'typography.letterSpacing'], [/^leading[-.]/, 'typography.lineHeight'],
  [/^breakpoint[-.]/, 'layout.breakpoint'], [/^container[-.]/, 'layout.container'], [/^inset[-.]shadow[-.]?/, 'elevation.insetShadow'], [/^drop[-.]shadow[-.]?/, 'elevation.dropShadow'], [/^shadow([-.]|$)/, 'elevation.shadow'],
  [/^blur[-.]/, 'effects.blur'], [/^perspective[-.]/, 'effects.perspective'], [/^aspect[-.]/, 'layout.aspect'], [/^ease[-.]/, 'motion.easing'], [/^animate[-.]/, 'motion.animation'], [/^spacing$/, 'spacing.scale'], [/^z[-.]?index[-.]|^z[-.]/, 'layout.zIndex'],
];

// Evaluation order for non-colour tokens: specific before general.
export const ORDER = ['accessibility', 'icon', 'time', 'scroll', 'blend', 'opacity', 'transform', 'content.fontFeatures', 'spacing.gutter', 'border.width', 'border.style', 'typography', 'motion', 'elevation', 'effects', 'radius', 'border', 'layout', 'spacing', 'sizing', 'interaction', 'content', 'other'];
const rank = (g) => { const i = ORDER.findIndex((p) => g.category === p || g.collection === p); return i < 0 ? ORDER.length : i; };
const NONCOLOR = GROUPS.filter((g) => g.collection !== 'color').map((g, i) => ({ g, i })).sort((a, b) => rank(a.g) - rank(b.g) || a.i - b.i).map((x) => x.g);
const COLORS = GROUPS.filter((g) => g.collection === 'color');

export function classify(name, value, dtcgType) { return classifyWhy(name, value, dtcgType).category; }
// Returns { category, by, rule }: which step of the fallback chain decided.
//   1 dtcg-type  2 namespace  3 string-content  4 palette-step  5 name-rule  6 value-is-colour  7 value-rule  8 value-is-size  9 unclassified
export function classifyWhy(name, value, dtcgType) {
  const n = String(name).replace(/^(--|\$|@)/, '').toLowerCase();
  const v = String(value ?? '').trim();
  if (dtcgType && DTCG_TO_CAT.has(dtcgType) && dtcgType !== 'color') return { category: DTCG_TO_CAT.get(dtcgType), by: 'dtcg-type', rule: dtcgType };
  const isCol = COLOR_RE.test(v) || RAW_HSL.test(v);
  const isNumOnly = /^-?\d+(\.\d+)?$/.test(v);
  if (/^(true|false|null)$/.test(v) || /^\(.*:.*\)$/s.test(v)) return { category: 'config.flag', by: 'value-rule', rule: 'boolean or map' };
  let colorNs = false;
  if (!isCol) for (const [re, cat] of NAMESPACES) if (re.test(n)) { if (cat) return { category: cat, by: 'namespace', rule: String(re) }; colorNs = /color/.test(String(re)); break; }
  const list = isCol || dtcgType === 'color' || colorNs ? COLORS : NONCOLOR;
  if (list === NONCOLOR && /^["'].*["']$/.test(v)) { for (const g of GROUPS) if (g.collection === 'content' && g.name && g.name.test(n)) return { category: g.category, by: 'string-content', rule: String(g.name) }; return { category: 'content.string', by: 'string-content', rule: 'quoted value' }; }
  if (list === COLORS && /(^|[-.])(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|grey|zinc|neutral|stone)[-.]?\d{2,3}([-.]|$)/.test(n) && !/(^|[-.])(text|fg|bg|background|border|surface)([-.]|$)/.test(n)) return { category: 'color.palette', by: 'palette-step', rule: 'hue + step number' };
  for (const g of list) if (g.name && g.name.test(n)) {
    if (g.category === 'layout.zIndex' && v && !isNumOnly && !/var\(/.test(v)) continue;
    if (g.valueGuard && v && !g.valueGuard.test(v)) continue;
    return { category: g.category, by: 'name-rule', rule: String(g.name).slice(0, 80) };
  }
  if (isCol || colorNs) return { category: 'color.palette', by: isCol ? 'value-is-colour' : 'namespace', rule: isCol ? 'colour value, no role in name' : 'color- prefix' };
  if (/^url\(/.test(v)) return { category: 'content.asset', by: 'value-rule', rule: 'url()' };
  for (const g of GROUPS) if (g.value && g.value.test(v)) return { category: g.category, by: 'value-rule', rule: String(g.value).slice(0, 80) };
  if (/^-?[\d.]+(px|rem|em)$/.test(v) || /^(clamp|calc|min|max)\(/.test(v)) return { category: 'sizing.size', by: 'value-is-size', rule: 'length value, no role in name' };
  return { category: 'other.misc', by: 'unclassified', rule: 'no rule matched' };
}

// Which value types each collection accepts. A token whose value type is not listed is reported as category-mismatch.
export const ACCEPTS = {
  color: ['color', 'gradient', 'keyword', 'function', 'list'], opacity: ['number', 'integer', 'percentage'], motion: ['duration', 'easing', 'keyword', 'list', 'transition', 'function', 'integer', 'number', 'fluid'],
  time: ['duration', 'integer', 'number', 'fluid'], spacing: ['dimension', 'viewport', 'percentage', 'fluid', 'list', 'keyword', 'integer', 'number'], sizing: ['dimension', 'viewport', 'percentage', 'fluid', 'keyword', 'integer', 'number', 'list'],
  radius: ['dimension', 'percentage', 'fluid', 'list', 'integer', 'number', 'keyword'], border: ['dimension', 'keyword', 'list', 'integer', 'number', 'fluid'], layout: ['dimension', 'viewport', 'percentage', 'fluid', 'integer', 'number', 'ratio', 'keyword', 'list', 'function'],
  typography: ['dimension', 'fluid', 'number', 'integer', 'percentage', 'keyword', 'list', 'string', 'composite'], elevation: ['shadow', 'list', 'keyword', 'function', 'dimension'], blend: ['keyword', 'list'],
  transform: ['number', 'integer', 'angle', 'dimension', 'percentage', 'function', 'keyword', 'list', 'fluid'], scroll: ['dimension', 'keyword', 'percentage', 'fluid', 'list', 'function', 'number', 'integer'],
  effects: ['function', 'dimension', 'list', 'keyword'], accessibility: ['dimension', 'number', 'integer', 'duration', 'keyword', 'list', 'color', 'ratio', 'percentage', 'fluid'], interaction: ['keyword', 'number', 'list', 'color'],
  content: ['string', 'url', 'list', 'keyword'],
  icon: ['dimension', 'number', 'integer', 'keyword', 'duration', 'easing', 'string', 'list', 'function', 'percentage', 'angle', 'fluid'],
};

export function groupPathFor(display, category, dotted) {
  const g = GROUP_BY_CAT.get(category);
  const strip = new Set((g?.strip || []).map((s) => s.toLowerCase()));
  let parts = display.split(dotted ? /[./]/ : /[-./_]/).filter(Boolean);
  if (parts.length > 1 && /^(theme|tokens|module|sys|ref|comp|global|semantic|alias|base|core)$/i.test(parts[0])) parts = parts.slice(1);
  for (const w of [g?.collection, 'color', 'colors', 'colour', 'tokens']) if (w) strip.add(w);
  const kept = parts.filter((p) => !strip.has(p.toLowerCase()));
  const out = kept.length ? kept : parts.slice(-1);
  return [...String(category).split('.'), ...out];
}


/* ---- value types: what kind of value a token holds (orthogonal to its category) ---- */
export const VALUE_TYPES = [
  ['reference', 'Alias (reference)'], ['color', 'Colour'], ['gradient', 'Gradient'], ['dimension', 'Dimension (px / rem / em)'], ['viewport', 'Viewport / container unit'], ['percentage', 'Percentage'],
  ['fluid', 'Fluid (clamp / calc / min / max)'], ['duration', 'Time (ms / s)'], ['easing', 'Easing curve'], ['angle', 'Angle (deg / turn)'], ['ratio', 'Ratio (a / b)'], ['number', 'Number (unitless)'],
  ['integer', 'Integer'], ['string', 'String'], ['url', 'URL'], ['keyword', 'Keyword'], ['list', 'List'], ['shadow', 'Shadow'], ['transition', 'Transition'], ['composite', 'Composite object'],
  ['boolean', 'Boolean'], ['map', 'Map'], ['function', 'Function (transform / filter …)'], ['empty', 'Empty'],
];
export function valueTypeOf(raw, resolved, category) {
  const r = String(raw ?? '').trim(); const v = String(resolved ?? raw ?? '').trim();
  if (!r) return 'empty';
  if (/^var\(\s*--[\w-]+\s*(,[^)]*)?\)$|^\{[\w.\-/]+\}$|^\$[\w-]+$|^@[\w-]+$/.test(r)) return 'reference';
  if (/^(true|false)$/.test(v)) return 'boolean';
  if (/^\(.*:.*\)$/s.test(v)) return 'map';
  if (/^\{.*\}$/s.test(v)) return 'composite';
  if (/^(repeating-)?(linear|radial|conic)-gradient\(/.test(v)) return 'gradient';
  if (COLOR_RE.test(v) || RAW_HSL.test(v)) return 'color';
  if (/^url\(/.test(v)) return 'url';
  if (/^["'].*["']$/.test(v)) return 'string';
  if (/^(clamp|calc|min|max)\(/.test(v)) return 'fluid';
  if (/^cubic-bezier\(|^steps\(|^linear\(|^(ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end)$/.test(v)) return 'easing';
  if (/^-?\d*\.?\d+(ms|s|min|h)$/.test(v) || (/^-?\d*\.?\d+m$/.test(v) && /^(time|motion)/.test(String(category)))) return 'duration';
  if (/^-?\d*\.?\d+(deg|turn|rad|grad)$/.test(v)) return 'angle';
  if (/^-?\d*\.?\d+(px|rem|em|pt|ch|ex|cap|lh|rlh)$/.test(v)) return 'dimension';
  if (/^-?\d*\.?\d+(vw|vh|dvh|svh|lvh|vmin|vmax|cqw|cqh|cqi|cqb|dvw|svw)$/.test(v)) return 'viewport';
  if (/^-?\d*\.?\d+%$/.test(v)) return 'percentage';
  if (/^\d+(\.\d+)?\s*\/\s*\d+(\.\d+)?$/.test(v)) return 'ratio';
  if (/^-?\d+$/.test(v)) return 'integer';
  if (/^-?\d*\.\d+$/.test(v)) return 'number';
  if (/^\w[\w-]*\(/.test(v)) return 'function';
  if (/inset|^-?\d.*\d(px|rem).*\s(#|rgb|hsl|oklch|black|white)|^0 \d/.test(v) && String(category).startsWith('elevation')) return 'shadow';
  if (String(category).startsWith('motion.transition')) return 'transition';
  if (/^[a-zA-Z-]+(\s+[a-zA-Z-]+)*$/.test(v)) return 'keyword';
  if (/,/.test(v)) return 'list';
  return 'list';
}
export const VALUE_FAMILY = { numeric: ['number', 'integer', 'ratio', 'percentage', 'angle'], time: ['duration', 'easing'], text: ['string', 'url', 'keyword'], size: ['dimension', 'viewport', 'fluid'] };
