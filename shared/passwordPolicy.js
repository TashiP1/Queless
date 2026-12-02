const passwordRequirement = 'Use 8 to 128 characters, including an uppercase letter, a number, and a special character.';

function isValidPassword(password) {
  return typeof password === 'string' &&
    password.length >= 8 && password.length <= 128 &&
    /\p{Lu}/u.test(password) && /\p{Nd}/u.test(password) && /[\p{P}\p{S}]/u.test(password);
}

module.exports = { isValidPassword, passwordRequirement };
