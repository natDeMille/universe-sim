// Tests for the list of lessons a person has chosen.
// Run with: node ui/my-lessons.test.mjs
import { myLessons } from './my-lessons.js';

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg || 'expected true'); }
const fake = (start = {}) => ({ kept: { ...start }, getItem(k) { return this.kept[k] ?? null; }, setItem(k, v) { this.kept[k] = v; } });
const all = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
const ids = (m) => m.from(all).map((l) => l.id).join();

console.log('\nchoosing lessons');
test('a new person starts with the starting lessons', () => ok(ids(myLessons(['a'], fake())) === 'a'));
test('added lessons are remembered, in teaching order', () => {
  const s = fake();
  const m = myLessons(['b'], s); m.add('c'); m.add('a'); m.add('a');
  ok(ids(myLessons(['b'], s)) === 'a,b,c');
});
test('removing every lesson stays removed', () => {
  const s = fake();
  myLessons(['a'], s).remove('a');
  ok(ids(myLessons(['a'], s)) === '');
});
test('a finished lesson stays finished if it is removed and added back', () => {
  const s = fake();
  const m = myLessons(['a'], s); m.finish('a'); m.remove('a'); m.add('a');
  ok(myLessons(['a'], s).isDone('a'));
});
test('a lesson that no longer exists is not shown', () => ok(ids(myLessons(['a', 'gone'], fake())) === 'a'));
test('broken or missing storage falls back', () => {
  ok(ids(myLessons(['a'], fake({ 'my-lessons': '{oops' }))) === 'a');
  const m = myLessons(['a'], undefined); m.add('b');
  ok(ids(m) === 'a,b');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed\n');
process.exit(failed ? 1 : 0);
