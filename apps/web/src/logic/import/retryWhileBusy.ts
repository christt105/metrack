const RETRIES = 6;
const WAIT_MS = 5_000;

/**
 * Asks again, a few seconds later, while the service behind the answer wants fewer requests. Gives the last answer
 * when it is still busy after about half a minute.
 */
export async function retryWhileBusy<T>(
  ask: () => Promise<T>,
  isBusy: (answer: T) => boolean,
  wait: (ms: number) => Promise<void>,
): Promise<T> {
  let answer = await ask();
  for (let retry = 0; retry < RETRIES && isBusy(answer); retry += 1) {
    await wait(WAIT_MS);
    answer = await ask();
  }
  return answer;
}
