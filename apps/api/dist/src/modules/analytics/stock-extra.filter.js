"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stockExtraFor = stockExtraFor;
function stockExtraFor(data, held) {
    const has = (key) => held.includes(key);
    return {
        ...data,
        lines: has('analytics.stock') ? data.lines : [],
        held: has('analytics.trade') ? data.held : [],
        statesByMonth: has('analytics.trade') ? data.statesByMonth : [],
        premiumCharged: has('analytics.market') ? data.premiumCharged : [],
    };
}
//# sourceMappingURL=stock-extra.filter.js.map