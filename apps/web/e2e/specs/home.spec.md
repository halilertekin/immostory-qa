# Home Page & Login Flow

## 1. Home Page Load
1.  Navigate to `/`.
2.  Assert that the page title contains "DakDak".
3.  Taking a screenshot of the home page.

## 2. Navigation to Login
1.  Click on the "Login" button (or link).
2.  Assert that the URL contains `/login` (or equivalent).
3.  Check for the presence of email and password input fields.

## 3. Login Attempt (Failure)
1.  Enter an invalid email "invalid@example.com".
2.  Enter any password.
3.  Click "Submit".
4.  Assert that an error message is displayed.
