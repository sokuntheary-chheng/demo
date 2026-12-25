import { weightsFromWishes } from '@where2open/scoring';
export function typeForRun(type, inputs) {
    const wishes = inputs?.preferences?.wishes;
    return wishes && wishes.length > 0 ? { ...type, weights: weightsFromWishes(type.weights, wishes) } : type;
}
//# sourceMappingURL=run-type.js.map