/**
 * 智能排序引擎
 * 基于前缀、频率、最近使用、上下文权重进行智能排序
 *
 * 排序算法：
 * 最终得分 = 前缀匹配分 × 0.3
 *           + 使用频率分 × 0.25
 *           + 最近使用分 × 0.25
 *           + 上下文相关分 × 0.2
 */

import { CompletionItem, CompletionKind } from './completion-engine';
import { calculateSimilarity, fuzzyMatch } from '../../../shared/utils';

/**
 * 排序上下文
 */
export interface RankingContext {
  /** 当前输入 */
  query: string;

  /** 当前目录 */
  cwd: string;

  /** 项目类型 */
  projectType?: string;

  /** 命令使用统计 */
  commandStats?: Map<string, { count: number; lastUsed: Date }>;
}

/**
 * 排序结果
 */
export interface RankedItem extends CompletionItem {
  /** 最终得分 */
  finalScore: number;

  /** 前缀匹配分 */
  prefixScore: number;

  /** 频率分 */
  frequencyScore: number;

  /** 最近使用分 */
  recencyScore: number;

  /** 上下文分 */
  contextScore: number;
}

/**
 * 智能排序引擎类
 */
export class RankingEngine {
  /**
   * 排序补全项
   */
  rank(items: CompletionItem[], context: RankingContext): RankedItem[] {
    const rankedItems = items.map((item) => this.rankItem(item, context));

    // 按最终得分降序排序
    rankedItems.sort((a, b) => b.finalScore - a.finalScore);

    return rankedItems;
  }

  /**
   * 排序单个补全项
   */
  private rankItem(item: CompletionItem, context: RankingContext): RankedItem {
    const prefixScore = this.calculatePrefixScore(item, context.query);
    const frequencyScore = this.calculateFrequencyScore(item, context);
    const recencyScore = this.calculateRecencyScore(item, context);
    const contextScore = this.calculateContextScore(item, context);

    // 加权计算最终得分
    const finalScore =
      prefixScore * 0.3 +
      frequencyScore * 0.25 +
      recencyScore * 0.25 +
      contextScore * 0.2;

    return {
      ...item,
      finalScore,
      prefixScore,
      frequencyScore,
      recencyScore,
      contextScore,
    };
  }

  /**
   * 计算前缀匹配分
   */
  private calculatePrefixScore(item: CompletionItem, query: string): number {
    if (!query) return 0.5;

    const label = item.filterText || item.label;
    const labelLower = label.toLowerCase();
    const queryLower = query.toLowerCase();

    // 完全匹配
    if (labelLower === queryLower) {
      return 1.0;
    }

    // 前缀匹配
    if (labelLower.startsWith(queryLower)) {
      // 前缀越短，分数越高
      const ratio = queryLower.length / labelLower.length;
      return 0.8 + ratio * 0.2;
    }

    // 子序列匹配
    if (fuzzyMatch(query, label)) {
      return 0.6;
    }

    // 相似度匹配
    const similarity = calculateSimilarity(queryLower, labelLower);
    return similarity * 0.5;
  }

  /**
   * 计算使用频率分
   */
  private calculateFrequencyScore(item: CompletionItem, context: RankingContext): number {
    const stats = context.commandStats?.get(item.label);
    if (!stats) return 0.3;

    // 对数归一化
    const maxCount = Math.max(
      ...Array.from(context.commandStats?.values() || []).map((s) => s.count),
      1,
    );

    return Math.log(stats.count + 1) / Math.log(maxCount + 1);
  }

  /**
   * 计算最近使用分
   */
  private calculateRecencyScore(item: CompletionItem, context: RankingContext): number {
    const stats = context.commandStats?.get(item.label);
    if (!stats?.lastUsed) return 0.2;

    const now = Date.now();
    const lastUsed = stats.lastUsed.getTime();
    const hoursSinceLastUse = (now - lastUsed) / (1000 * 60 * 60);

    // 指数衰减：1小时内满分，之后逐渐衰减
    return Math.exp(-hoursSinceLastUse / 168); // 168 小时 = 1 周
  }

  /**
   * 计算上下文相关分
   */
  private calculateContextScore(item: CompletionItem, context: RankingContext): number {
    let score = 0.5;

    // 根据补全类型调整
    switch (item.kind) {
      case CompletionKind.COMMAND:
        score += 0.1;
        break;
      case CompletionKind.SUBCOMMAND:
        score += 0.15;
        break;
      case CompletionKind.SCRIPT:
        score += 0.2; // 项目脚本优先
        break;
      case CompletionKind.BRANCH:
        score += 0.15;
        break;
      case CompletionKind.FILE:
      case CompletionKind.DIRECTORY:
        score += 0.05;
        break;
    }

    // 根据来源调整
    switch (item.source) {
      case 'npm':
      case 'make':
        if (context.projectType === 'node' || context.projectType === 'make') {
          score += 0.2;
        }
        break;
      case 'git':
        if (context.projectType === 'git') {
          score += 0.15;
        }
        break;
      case 'history':
        score += 0.1;
        break;
    }

    return Math.min(1, score);
  }

  /**
   * 批量排序（带去重）
   */
  rankAndDeduplicate(items: CompletionItem[], context: RankingContext): RankedItem[] {
    // 去重
    const seen = new Set<string>();
    const uniqueItems = items.filter((item) => {
      const key = item.label;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    return this.rank(uniqueItems, context);
  }

  /**
   * 获取 Top N 结果
   */
  getTopN(items: CompletionItem[], context: RankingContext, n: number): RankedItem[] {
    const ranked = this.rankAndDeduplicate(items, context);
    return ranked.slice(0, n);
  }
}
