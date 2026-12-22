import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  groupPollDeadlineMs,
  replyAsksChoice,
  replyMentionsMediaKind,
  replyLooksRefusalOrError,
  replyPromisesAsyncMedia,
  stripWidgetPlaceholders,
} from '../src/lib/groupRound.ts';

const BASE = 90_000;

test('promising a video does not settle: budget extends to ~420s', () => {
  const reply = '好的，正在为你生成视频，渲染完成后发给你。';
  assert.equal(replyPromisesAsyncMedia(reply), true);
  assert.equal(replyMentionsMediaKind(reply, '做个视频'), 'video');
  assert.equal(groupPollDeadlineMs('做个视频', reply, BASE), 420_000);
});

test('promising an image/audio extends to ~180s', () => {
  assert.equal(
    groupPollDeadlineMs('画一张图', '这就生成图片，出图后发给你。', BASE),
    180_000
  );
  assert.equal(
    groupPollDeadlineMs('来段音乐', '正在为你生成音频，完成后发给你。', BASE),
    180_000
  );
});

test('prompt media kind is used when the reply does not name one', () => {
  const reply = '好的，正在为你生成，渲染完成后发给你。';
  assert.equal(replyMentionsMediaKind(reply, '帮我做一段视频'), 'video');
  assert.equal(groupPollDeadlineMs('帮我做一段视频', reply, BASE), 420_000);
  // Reply wording wins over the prompt.
  assert.equal(
    replyMentionsMediaKind('正在为你生成图片', '帮我做一段视频'),
    'image'
  );
});

test('generic filler does not extend polling', () => {
  for (const reply of ['请稍等。', '处理中，请稍候。', '稍等一下，马上好。']) {
    assert.equal(replyPromisesAsyncMedia(reply), false, reply);
    assert.equal(groupPollDeadlineMs('做一段视频', reply, BASE), BASE, reply);
  }
});

test('ordinary finished replies keep the base budget', () => {
  const reply = '这是我的结论：方案可行，成本约三万元。';
  assert.equal(replyPromisesAsyncMedia(reply), false);
  assert.equal(groupPollDeadlineMs('评估方案', reply, BASE), BASE);
});

test('asking the user to choose settles immediately', () => {
  assert.equal(replyAsksChoice('你想选哪一个风格？写实还是卡通？'), true);
  assert.equal(replyAsksChoice('Which one do you prefer?'), true);
  // No question mark / no choice wording: not a choice prompt.
  assert.equal(replyAsksChoice('我建议选第一个风格。'), false);
  assert.equal(replyAsksChoice('你觉得这个方案怎么样？'), false);
});

test('widget placeholders are stripped and blank lines collapsed', () => {
  assert.equal(
    stripWidgetPlaceholders('结论如下。\n\n[[hatch_widget:abc-123]]\n\n第二段。'),
    '结论如下。\n\n第二段。'
  );
  assert.equal(stripWidgetPlaceholders('[[hatch_widget:x]]'), '');
  assert.equal(stripWidgetPlaceholders('没有占位符的回复'), '没有占位符的回复');
  assert.equal(stripWidgetPlaceholders(''), '');
});

test('refusal/error settles: no extended media wait', () => {
  for (const reply of [
    '抱歉，我无法生成这个视频。',
    '正在为你生成视频，但生成失败了，请重试。',
    "Sorry, I can't generate that video.",
    'Something went wrong while generating your image.',
  ]) {
    assert.equal(replyLooksRefusalOrError(reply), true, reply);
    assert.equal(groupPollDeadlineMs('做个视频', reply, BASE), BASE, reply);
  }
  assert.equal(replyLooksRefusalOrError('好的，正在生成视频'), false);
  assert.equal(replyLooksRefusalOrError(''), false);
});

test('choice question / widget placeholder settles despite media promise', () => {
  assert.equal(groupPollDeadlineMs('做个视频',
    '我来生成视频，你想选哪一个风格？写实还是卡通？', BASE), BASE);
  assert.equal(groupPollDeadlineMs('做个视频',
    '正在生成视频 [[hatch_widget:abc]]', BASE), BASE);
});
