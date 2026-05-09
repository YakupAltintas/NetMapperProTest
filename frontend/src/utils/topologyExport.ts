import type { Node, Edge } from 'reactflow';

type ExportTheme = {
  background: string;
  canvasPadding: number;
  node: {
    width: number;
    height: number;
    radius: number;
    fill: string;
    fillCore: string;
    stroke: string;
    strokeCore: string;
    text: string;
    subtext: string;
  };
  edge: {
    stroke: string;
    strokeBackbone: string;
    strokeWidth: number;
    strokeWidthBackbone: number;
    labelBg: string;
    labelStroke: string;
    labelText: string;
  };
};

const DEFAULT_THEME: ExportTheme = {
  background: '#020617', // daha sade, koyu lacivert
  canvasPadding: 64,
  node: {
    width: 180,
    height: 64,
    radius: 12,
    fill: '#020617',
    fillCore: '#020617',
    stroke: '#475569',
    strokeCore: '#38bdf8',
    text: '#e5e7eb',
    subtext: '#94a3b8',
  },
  edge: {
    stroke: '#38bdf8',
    strokeBackbone: '#6366f1',
    strokeWidth: 1.6,
    strokeWidthBackbone: 2.4,
    labelBg: '#020617',
    labelStroke: '#38bdf8',
    labelText: '#e0f2fe',
  },
};

type ExportNodeInfo = {
  id: string;
  title: string;
  subtitle: string;
  kind: 'router' | 'switch' | 'firewall' | 'server' | 'ap' | 'endpoint' | 'unknown';
  isCore: boolean;
};

type ExportEdgeInfo = {
  id: string;
  source: string;
  target: string;
  protocol?: string;
  backbone: boolean;
};

function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function inferKind(typeStr: string): ExportNodeInfo['kind'] {
  const t = (typeStr || '').toLowerCase();
  if (t.includes('router') || t.includes('gateway')) return 'router';
  if (t.includes('switch')) return 'switch';
  if (t.includes('firewall')) return 'firewall';
  if (t.includes('ap') || t.includes('access-point') || t.includes('access point')) return 'ap';
  if (t.includes('server') || t.includes('database') || t.includes('storage')) return 'server';
  if (t.includes('pc') || t.includes('printer') || t.includes('phone') || t.includes('camera'))
    return 'endpoint';
  return 'unknown';
}

function extractNodes(nodes: Node[]): ExportNodeInfo[] {
  return nodes.map((n) => {
    const dev: any = (n as any).data?.device;
    const typeStr: string =
      (dev && (dev.device_type || dev.type || dev.os_family || dev.vendor)) || (n as any).data?.type || '';

    const hostname = (dev?.hostname || '').toString();
    const ip = (dev?.ip || n.id || '').toString();

    return {
      id: String(n.id),
      title: hostname || ip || 'Unknown',
      subtitle: ip && hostname ? ip : hostname ? '' : ip,
      kind: inferKind(typeStr),
      isCore: Boolean((n as any).data?.isCore),
    };
  });
}

function extractEdges(edges: Edge[]): ExportEdgeInfo[] {
  return edges.map((e) => {
    const protocol =
      (e as any).data?.protocol ||
      (typeof e.label === 'string' ? e.label : '') ||
      '';

    return {
      id: String(e.id),
      source: String(e.source),
      target: String(e.target),
      protocol: protocol ? String(protocol) : undefined,
      backbone: Boolean((e as any).data?.backbone),
    };
  });
}

// Önceki sürümde kullanılan ikon çizimleri artık gerekmiyor; minimalist kart tasarımına geçtik.

export async function exportTopologyAsProSvg(
  nodes: Node[],
  edges: Edge[],
  opts?: {
    filename?: string;
    theme?: Partial<ExportTheme>;
    direction?: 'RIGHT' | 'DOWN' | 'LEFT' | 'UP';
  }
): Promise<void> {
  const theme: ExportTheme = {
    ...DEFAULT_THEME,
    ...(opts?.theme || {}),
    node: { ...DEFAULT_THEME.node, ...(opts?.theme?.node || {}) },
    edge: { ...DEFAULT_THEME.edge, ...(opts?.theme?.edge || {}) },
  };

  const exportNodes = extractNodes(nodes);
  const exportEdges = extractEdges(edges);

  // ReactFlow içindeki mevcut yerleşimi kullan: node.position değerlerini al
  const nodePos = new Map<string, { x: number; y: number; w: number; h: number }>();
  for (const n of nodes) {
    const id = String(n.id);
    const meta = exportNodes.find((en) => en.id === id);
    if (!meta) continue;
    const pos = (n as any).position || { x: 0, y: 0 };
    nodePos.set(id, {
      x: Number(pos.x || 0),
      y: Number(pos.y || 0),
      w: theme.node.width,
      h: theme.node.height,
    });
  }

  // Compute bounds from mevcut node pozisyonları
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const [, p] of nodePos) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + p.w);
    maxY = Math.max(maxY, p.y + p.h);
  }

  if (!Number.isFinite(minX)) {
    // Nothing to export
    return;
  }

  const pad = theme.canvasPadding;
  const viewX = minX - pad;
  const viewY = minY - pad;
  const viewW = (maxX - minX) + pad * 2;
  const viewH = (maxY - minY) + pad * 2;

  const edgeById = new Map(exportEdges.map((e) => [e.id, e] as const));

  const edgeSvgParts: string[] = [];
  for (const e of exportEdges) {
    const meta = edgeById.get(String(e.id));
    const srcPos = nodePos.get(e.source);
    const tgtPos = nodePos.get(e.target);
    if (!srcPos || !tgtPos) continue;

    const x1 = srcPos.x + srcPos.w / 2;
    const y1 = srcPos.y + srcPos.h / 2;
    const x2 = tgtPos.x + tgtPos.w / 2;
    const y2 = tgtPos.y + tgtPos.h / 2;

    const d = `M ${x1.toFixed(2)} ${y1.toFixed(2)} L ${x2.toFixed(2)} ${y2.toFixed(2)}`;

    const isBackbone = Boolean(meta?.backbone);
    const stroke = isBackbone ? theme.edge.strokeBackbone : theme.edge.stroke;
    const strokeWidth = isBackbone ? theme.edge.strokeWidthBackbone : theme.edge.strokeWidth;

    edgeSvgParts.push(
      `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#arrow)"/>`
    );

    const protocol = meta?.protocol ? meta.protocol.toUpperCase() : '';
    if (protocol && protocol !== 'UNKNOWN') {
      const labelText = escapeXml(protocol);
      const labelX = (x1 + x2) / 2;
      const labelY = (y1 + y2) / 2;
      const pillW = Math.max(36, protocol.length * 7.2 + 18);
      const pillH = 18;
      const x = labelX - pillW / 2;
      const y = labelY - pillH / 2;
      edgeSvgParts.push(
        `<g>
          <rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${pillW.toFixed(2)}" height="${pillH}" rx="9" fill="${theme.edge.labelBg}" stroke="${theme.edge.labelStroke}" stroke-width="1"/>
          <text x="${labelX.toFixed(2)}" y="${(labelY + 5.2).toFixed(2)}" text-anchor="middle" font-family="SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace" font-size="10" fill="${theme.edge.labelText}">${labelText}</text>
        </g>`
      );
    }
  }

  const nodeSvgParts: string[] = [];
  for (const n of exportNodes) {
    const p = nodePos.get(n.id);
    if (!p) continue;

    const isCore = n.isCore;
    const stroke = isCore ? theme.node.strokeCore : theme.node.stroke;
    const fill = isCore ? theme.node.fillCore : theme.node.fill;

    const title = escapeXml(n.title);
    const subtitle = escapeXml(n.subtitle);

    nodeSvgParts.push(
      `<g>
        <rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="${theme.node.radius}" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>
        <text x="${(p.x + 12).toFixed(2)}" y="${(p.y + 30).toFixed(2)}" font-family="system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif" font-size="13" font-weight="600" fill="${theme.node.text}">${title}</text>
        ${
          subtitle
            ? `<text x="${(p.x + 12).toFixed(2)}" y="${(p.y + 46).toFixed(2)}" font-family="SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace" font-size="11" fill="${theme.node.subtext}">${subtitle}</text>`
            : ''
        }
      </g>`
    );
  }

  const EXPORT_WIDTH = 1600;
  const EXPORT_HEIGHT = 900;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${EXPORT_WIDTH}" height="${EXPORT_HEIGHT}" viewBox="${viewX} ${viewY} ${viewW} ${viewH}">
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="${theme.edge.stroke}"/>
    </marker>
  </defs>

  <rect x="${viewX}" y="${viewY}" width="${viewW}" height="${viewH}" fill="${theme.background}"/>

  <g>
    ${edgeSvgParts.join('\n')}
  </g>

  <g>
    ${nodeSvgParts.join('\n')}
  </g>
</svg>`;

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = opts?.filename || 'network-topology.svg';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}


