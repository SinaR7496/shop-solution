# Admin & Identity

Who a person is in the shop, how they prove it once, and what they are allowed to do in every module.

## Language

### Identity and access

**Account**:
One person's sign-in identity in the shop. Staff and customers have the same kind of account.
_Avoid_: User profile, login

**Session**:
The proof, issued once by Admin & Identity at sign-in, that an account is signed in. Every module accepts the same session; nobody signs in twice.
_Avoid_: Token, module login

**Permission**:
A named right to perform one kind of operation, such as `offers:approve`. Modules decide access by permission, never by role.
_Avoid_: Right, scope

**Role**:
A named bundle of permissions granted to an account. A module's staff role is named `<module>_staff`.
_Avoid_: Group, user type

**Staff user**:
An account that holds at least one role. A staff user can also shop as a customer.
_Avoid_: Admin, employee account

### Test state

**Test customer**:
The one fixed account that plays the customer in the demo story.
_Avoid_: Demo user, dummy customer

**Reset**:
Bringing a module back to its known test state, so every test run starts from the same data.
_Avoid_: Wipe, cleanup
