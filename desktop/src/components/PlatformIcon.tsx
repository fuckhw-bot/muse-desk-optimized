import React from 'react';
import {
  Bean,
  BookOpen,
  Bot,
  Brain,
  Cloud,
  Compass,
  Feather,
  Fish,
  Flame,
  Footprints,
  Gem,
  Globe,
  Infinity as InfinityIcon,
  MessageSquare,
  MessagesSquare,
  MoonStar,
  Search,
  Shell,
  Sparkles,
  Star,
  Waves,
  Zap,
} from 'lucide-react';
import type { AccountPlatform } from '../types';

/**
 * One distinct Lucide icon per platform. Previously Sparkles/Brain/
 * MessageSquare were each reused for 3 platforms, so the contacts
 * index rail and the add-account grid were indistinguishable.
 */
const PLATFORM_ICONS: Record<AccountPlatform, typeof Bot> = {
  muse: Sparkles,
  hark: Waves,
  chatgpt: MessageSquare,
  claude: Feather,
  gemini: Star,
  grok: Zap,
  perplexity: Search,
  copilot: Compass,
  poe: MessagesSquare,
  metaai: InfinityIcon,
  deepseek: Fish,
  doubao: Bean,
  kimi: MoonStar,
  qianwen: Cloud,
  wenxin: BookOpen,
  chatglm: Brain,
  yuanbao: Gem,
  xinghuo: Flame,
  hailuo: Shell,
  stepfun: Footprints,
  custom: Globe,
};

export const PlatformIcon: React.FC<{
  platform: AccountPlatform;
  className?: string;
}> = ({ platform, className }) => {
  const Icon = PLATFORM_ICONS[platform] ?? Bot;
  return <Icon className={className} aria-hidden="true" />;
};
