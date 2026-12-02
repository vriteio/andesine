interface BulkActionSuccess<Item, Value> {
  item: Item;
  value: Value;
}

interface BulkActionFailure<Item> {
  error: unknown;
  item: Item;
}

interface BulkActionResult<Item, Value> {
  failed: BulkActionFailure<Item>[];
  successful: BulkActionSuccess<Item, Value>[];
}
interface BulkActionTexts {
  /** For one item, then after the count of several, e.g. ["Guest removed", "guests removed"]. */
  done: [string, string];
  failed: [string, string];
}
interface BulkActionNotification {
  type: "success" | "error";
  text: string;
}

const settleBulkAction = async <Item, Value>(
  items: Item[],
  action: (item: Item) => Promise<Value>
): Promise<BulkActionResult<Item, Value>> => {
  const results = await Promise.allSettled(items.map(async (item) => action(item)));
  const settled: BulkActionResult<Item, Value> = { failed: [], successful: [] };

  results.forEach((result, index) => {
    const item = items[index];

    if (result.status === "fulfilled") {
      settled.successful.push({ item, value: result.value });
    } else {
      settled.failed.push({ error: result.reason, item });
    }
  });

  return settled;
};

const notifyBulkResult = (
  notify: (notification: BulkActionNotification) => void,
  result: BulkActionResult<unknown, unknown>,
  texts: BulkActionTexts
): void => {
  const pick = (count: number, [one, many]: [string, string]) => {
    return count > 1 ? `${count} ${many}` : one;
  };

  result.failed.forEach(({ error }) => console.error(error));

  if (result.successful.length > 0) {
    notify({ type: "success", text: pick(result.successful.length, texts.done) });
  }

  if (result.failed.length > 0) {
    notify({ type: "error", text: pick(result.failed.length, texts.failed) });
  }
};

export { notifyBulkResult, settleBulkAction };
export type { BulkActionFailure, BulkActionResult, BulkActionSuccess };
