# Support notes — returns-api

returns-api is the returns API of a fictional home-textiles online store. These notes describe returns.

## Returns

The customer asks to return an item from an order that was already delivered.
If more than 30 days have passed since delivery, the return is rejected.
If the item came back used or without tags and there is no defect, the return is rejected.
If the reason is a factory defect, the return is accepted and an exchange or a refund to the same payment method is offered.

## Architecture

The layers, from outside in, are Store and API.
The API receives the request, applies the rules and records the result.
The store only shows the return status. It does not decide whether the return proceeds.
The store does not call the payment provider: the refund comes from the API.

## Data

An order identifies the purchase and stores the delivery date and the status.
An order can originate several returns.
A return records the reason, the status and the order it belongs to.

## Quality

No change is merged if the tests do not pass on commit.
Typecheck must pass before merge.
