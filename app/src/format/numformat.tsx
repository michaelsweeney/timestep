import { format, timeFormat } from 'd3';

function formatDomain(ar) {
  let [min, max] = ar;
  let absmin = Math.abs(min);
  let absmax = Math.abs(max);
  let spread = max - min;
  let ideal = Math.max(spread, absmin, absmax);
  return formatFunc(ideal);
}

function formatInt(n) {
  if (!isFinite(+n)) {
    return 0;
  }
  if (n == 0) {
    return 0;
  } else {
    return formatFunc(n)(+n);
  }
}

function formatFunc(n) {
  if (!isFinite(+n) || n == 0) {
    return () => '0';
  }
  n = Math.abs(n);

  if (n < 0.001) {
    return format('.1e');
  }

  if (n < 1) {
    return format('.2n');
  }

  if (n < 10) {
    format('.2n');
  }

  if (n < 1000) {
    return format(',.0f');
  }
  if (n < 1000000) {
    return format('.3s');
  }
  if (n >= 1000000) {
    return format('.3s');
  } else {
    return format(',.0f');
  }
}

function formatTabular(n) {
  if (!isFinite(+n)) {
    return 0;
  }

  if (n == 0) {
    return 0;
  }

  const size = Math.abs(n);
  if (size < 0.001) {
    return format('.2e')(+n);
  }

  if (size < 0.01) {
    return format('.4f')(+n);
  }

  if (size < 1) {
    return format('.3f')(+n);
  }

  if (size < 10) {
    format('.3f')(+n);
  }
  if (size < 100) {
    format('.2f')(+n);
  }
  if (size < 1000) {
    return format(',.1f')(+n);
  }

  if (size < 1000000) {
    return format('.2s')(+n);
  }

  if (size >= 1000000) {
    return format('.2e')(+n);
  } else {
    return format(',.0f')(+n);
  }
}

function formatDate(n) {
  let parsestr = '%d %b, %H:%M';
  return timeFormat(parsestr)(n);
}

export { formatInt, formatDate, formatTabular, formatDomain };
