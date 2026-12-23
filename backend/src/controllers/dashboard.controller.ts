import type { Request, Response } from 'express';
import { getDashboardSummary } from '../services/dashboard.service';
import { getTodayIsoDate } from '../utils/date';
import { sendSuccess } from '../utils/response';

export async function getDashboard(req: Request, res: Response): Promise<void> {
  const query = req.query as { date?: string; heatmap_end_date?: string };
  const date = query.date ?? getTodayIsoDate();
  const heatmapEndDate = query.heatmap_end_date ?? date;

  const summary = await getDashboardSummary(req.auth!, date, heatmapEndDate);
  sendSuccess(res, summary, 200);
}
