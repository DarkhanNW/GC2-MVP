function isValidMobile(value) {
  return typeof value === 'string' && /^09\d{9}$/.test(value.trim());
}

function isValidEmail(value) {
  return (
    typeof value === 'string' &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
  );
}

module.exports = { isValidMobile, isValidEmail };
