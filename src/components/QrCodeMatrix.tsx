import React, { useMemo } from 'react';
import QRCode from 'qrcode';

interface QrCodeMatrixProps {
  value: string;
  size?: number;
}

export const QrCodeMatrix: React.FC<QrCodeMatrixProps> = ({ value, size = 148 }) => {
  const { gridSize, cells } = useMemo(() => {
    const qr = QRCode.create(value || 'https://localhost', {
      errorCorrectionLevel: 'M',
    });
    const count = qr.modules.size;
    const matrix: boolean[][] = [];
    for (let r = 0; r < count; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < count; c++) {
        row.push(Boolean(qr.modules.get(r, c)));
      }
      matrix.push(row);
    }
    return { gridSize: count, cells: matrix };
  }, [value]);

  const quietZone = 2;
  const viewBoxSize = gridSize + quietZone * 2;

  return (
    <div className="inline-flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-3">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
        role="img"
        aria-label={`QR Code para ${value}`}
        className="block"
        shapeRendering="crispEdges"
      >
        <rect width={viewBoxSize} height={viewBoxSize} fill="#FFFFFF" />
        {cells.map((row, r) =>
          row.map((filled, c) =>
            filled ? (
              <rect
                key={`${r}-${c}`}
                x={c + quietZone}
                y={r + quietZone}
                width={1}
                height={1}
                fill="#0F172A"
              />
            ) : null,
          ),
        )}
      </svg>
    </div>
  );
};
