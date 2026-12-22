import { randomUUID } from 'node:crypto';
import { ConditionalCheckFailedException, DynamoDBClient, PutItemCommand, UpdateItemCommand } from '@aws-sdk/client-dynamodb';
import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import { CHOICES } from '../../../site/src/choices';

const db = new DynamoDBClient(), bus = new EventBridgeClient();
const TableName = process.env.TABLE!, PAUSE = 1500, HOURS = 3;
interface Event { routeKey: string; pathParameters?: { code?: string }; headers: Record<string, string | undefined>; body?: string; isBase64Encoded?: boolean }
const answer = (statusCode: number, body: object = {}) => ({ statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(body) });

/** Phones get an id for their room, and with it one send every 1.5 seconds. */
export const handler = async (event: Event) => {
  const room = event.pathParameters?.code ?? '', now = Date.now(), seconds = Math.floor(now / 1000);
  if (!/^[A-Z0-9]{4}$/.test(room)) return answer(400);

  if (event.routeKey.endsWith('/phones')) {
    const phone = randomUUID();
    await db.send(new PutItemCommand({ TableName, Item: { phone: { S: phone }, room: { S: room }, nextAt: { N: '0' }, expires: { N: String(seconds + HOURS * 3600) } } }));
    return answer(201, { phone });
  }

  const choice = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body ?? '', phone = event.headers['x-phone'];
  if (!(CHOICES as readonly string[]).includes(choice)) return answer(400);
  if (!phone) return answer(403);
  try {
    await db.send(new UpdateItemCommand({
      TableName, Key: { phone: { S: phone } }, UpdateExpression: 'SET nextAt = :next',
      ConditionExpression: 'room = :room AND expires > :seconds AND nextAt <= :now', ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
      ExpressionAttributeValues: { ':next': { N: String(now + PAUSE) }, ':room': { S: room }, ':seconds': { N: String(seconds) }, ':now': { N: String(now) } },
    }));
  } catch (e) {
    if (!(e instanceof ConditionalCheckFailedException)) throw e;
    const known = e.Item?.room?.S === room && Number(e.Item.expires?.N) > seconds;
    return answer(known ? 429 : 403); // too fast, or an id that is not (or no longer) good for this room
  }
  const { FailedEntryCount } = await bus.send(new PutEventsCommand({ Entries: [{
    EventBusName: process.env.BUS, Source: 'live-room', DetailType: 'Crossing', Detail: JSON.stringify({ id: randomUUID(), room, choice }),
  }] }));
  return answer(FailedEntryCount ? 502 : 202);
};
