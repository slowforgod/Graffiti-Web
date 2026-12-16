// Dates shown on the tree are Korean time, whatever the device's time zone (W-12).
const parts = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Seoul',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});

function kst(iso: string): { month: number; day: number; hour: number; minute: number } {
  const get = (type: string) => Number(parts.formatToParts(new Date(iso)).find((p) => p.type === type)?.value);
  return { month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') };
}

// "12월 17일 오전 6시", with minutes only when there are some.
export function kstDayTime(iso: string): string {
  const { month, day, hour, minute } = kst(iso);
  const period = hour < 12 ? '오전' : '오후';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${month}월 ${day}일 ${period} ${h12}시${minute === 0 ? '' : ` ${minute}분`}`;
}
