import type { ContentItem, ProductionStage } from '../types/cms';
import { localDateKey } from './date';

// Production is finished in these stages, so a passed target date is not late work.
const FINISHED_STAGES: ProductionStage[] = ['Approved', 'Scheduled', 'Published'];

export const isOverdue = (content: ContentItem, today = localDateKey()) =>
  !FINISHED_STAGES.includes(content.status) && content.targetPublishDate < today;
