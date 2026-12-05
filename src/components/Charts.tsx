import { useEffect, useRef } from 'react';
import {
  Chart,
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  DoughnutController,
  ArcElement,
  Tooltip,
  Legend,
} from 'chart.js';

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  DoughnutController,
  ArcElement,
  Tooltip,
  Legend
);

interface QuarterChartProps {
  counts: number[];
}

export function QuarterChart({ counts }: QuarterChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<'bar'> | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    chartRef.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: ['Q1', 'Q2', 'Q3', 'Q4 (Oct)'],
        datasets: [
          {
            data: counts,
            backgroundColor: ['#4588f3', '#4e9cff', '#52b9ee', '#52d4cc'],
            borderRadius: 7,
            barPercentage: 0.55,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.raw} segmen bertanda YES`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              color: '#9cafc9',
              font: { family: 'DM Sans' },
            },
          },
          y: {
            beginAtZero: true,
            ticks: {
              color: '#8398b4',
              precision: 0,
            },
            grid: {
              color: '#263750',
            },
          },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [counts]);

  return <canvas ref={canvasRef} role="img" aria-label="Grafik jumlah segmen repetitive per kuartal" />;
}

interface AreaDoughnutChartProps {
  labels: string[];
  values: number[];
}

export function AreaDoughnutChart({ labels, values }: AreaDoughnutChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<'doughnut'> | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    chartRef.current = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [
          {
            data: values,
            backgroundColor: ['#5495ff', '#49d5d0', '#a68bff', '#ffba64'],
            borderColor: '#101b2d',
            borderWidth: 5,
            hoverOffset: 5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '70%',
        plugins: {
          legend: {
            position: 'right',
            labels: {
              color: '#bbcae0',
              boxWidth: 9,
              boxHeight: 9,
              padding: 13,
              font: { family: 'DM Sans', size: 11 },
            },
          },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [labels, values]);

  return <canvas ref={canvasRef} role="img" aria-label="Grafik distribusi segmen per area" />;
}
