import React from 'react';
import {
  Bot,
  Brain,
  Compass,
  Globe,
  MessageSquare,
  MoonStar,
  Search,
  Sparkles,
  Waves,
  Zap,
} from 'lucide-react';
import type { AccountPlatform } from '../types';

/** Lucide icon per platform (replaces single-character glyph badges). */
const PLATFORM_ICONS: Record<AccountPlatform, typeof Bot> = {
  muse: Sparkles,
  hark: Waves,
  chatgpt: MessageSquare,
  claude: Brain,
  gemini: Sparkles,
  grok: Zap,
  perplexity: Search,
  copilot: Compass,
  poe: Bot,
  metaai: Globe,
  deepseek: Brain,
  doubao: MessageSquare,
  kimi: MoonStar,
  qianwen: Sparkles,
  wenxin: Bot,
  chatglm: Brain,
  yuanbao: MessageSquare,
  xinghuo: Zap,
  hailuo: Waves,
  stepfun: Compass,
  custom: Globe,
};

export const PlatformIcon: React.FC<{
  platform: AccountPlatform;
  className?: string;
}> = ({ platform, className }) => {
  const Icon = PLATFORM_ICONS[platform] ?? Bot;
  return <Icon className={className} aria-hidden="true" />;
};
