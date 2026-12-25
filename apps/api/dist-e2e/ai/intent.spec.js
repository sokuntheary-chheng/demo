import { describe, expect, it } from '@jest/globals';
import { classify, mentionedFactor, mentionedSite } from './intent.js';
describe('classify', () => {
    it.each([
        ['', 1, 'help'],
        ['what can you do?', 1, 'help'],
        ['Why does Site A score that way?', 2, 'explain'],
        ['Explain this score', 1, 'explain'],
        ['Why is Site A better than Site B?', 2, 'compare'],
        ['Which one should I choose?', 3, 'compare'],
        ['Compare my sites', 2, 'compare'],
        ['Why is competition low?', 1, 'weak_factor'],
        ['Why is the population score so high?', 2, 'weak_factor'],
        ['Who are the competitors?', 1, 'competitors'],
        ['What if population mattered more?', 2, 'what_if'],
        ['Which weights should I change?', 2, 'what_if'],
        ['How reliable is this data?', 1, 'limitations'],
        ['What are the limitations?', 2, 'limitations'],
        ['Is the rent affordable here?', 1, 'unsupported'],
        ['Will I make a profit?', 1, 'unsupported'],
        ['Where should I open?', 1, 'unsupported'],
        ['blah blah', 1, 'help'],
    ])('%s (%i sites) -> %s', (question, sites, expected) => {
        expect(classify(question, sites)).toBe(expected);
    });
    it('does not offer a comparison for a single site', () => {
        expect(classify('which is better?', 1)).not.toBe('compare');
    });
});
describe('mentions', () => {
    it('finds a factor by its everyday words', () => {
        expect(mentionedFactor('why so few residents')).toBe('population');
        expect(mentionedFactor('are there enough universities')).toBe('target');
        expect(mentionedFactor('bus access')).toBe('accessibility');
        expect(mentionedFactor('nothing relevant')).toBeNull();
    });
    it('finds a site letter only when it exists', () => {
        expect(mentionedSite('why is site b weak', 3)).toBe(1);
        expect(mentionedSite('why is Site D weak', 3)).toBeNull();
        expect(mentionedSite('why is it weak', 3)).toBeNull();
    });
});
//# sourceMappingURL=intent.spec.js.map