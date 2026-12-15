// src/lib/graphql/auth.ts
import "server-only";

export const REPLY_TO_REVIEW_MUTATION = `
  mutation ReplyToProductReview($reviewId: Int!, $content: String!) {
    replyToProductReview(input: { reviewId: $reviewId, content: $content }) {
      success
    }
  }
`;

export const WRITE_REVIEW_MUTATION = `
  mutation WriteProductReview($productId: Int!, $rating: Int!, $content: String!) {
    writeReview(input: { commentOn: $productId, rating: $rating, content: $content }) {
      review {
        id
        databaseId
        approved
        content
      }
      rating
    }
  }
`;

const CUSTOMER_ORDER_FIELDS = `
        id databaseId orderNumber status date cancelledAt total
        paymentState fulfillmentSummary retryMode payDeadline
        lineItems {
          nodes {
            id databaseId quantity total
            fulfillmentStatus
            cdkeyReady
            btlProductId
            btlVariationId
            btlUnitPrice
            customerMessage
            product { node { name databaseId } }
            metaData { key value }
          }
        }
`;

export const RETURNED_ORDER_QUERY = `
  query ReturnedOrder($orderId: Int!) {
    myOrderStatus(orderId: $orderId) { ${CUSTOMER_ORDER_FIELDS} }
  }
`;

export const CUSTOMER_ORDERS_QUERY = `
  query GetCustomerOrders($after: String, $statuses: [String], $search: String) {
    myOrders(first: 10, after: $after, statuses: $statuses, search: $search) {
      pageInfo { hasNextPage endCursor }
      nodes {
        ${CUSTOMER_ORDER_FIELDS}
      }
    }
    customer {
      downloadableItems {
        nodes { downloadId url product { databaseId } }
      }
    }
  }
`;

export const DASHBOARD_SUMMARY_QUERY = `
  query GetDashboardSummary {
    customer {
      orders(first: 3, where: { statuses: [PROCESSING, COMPLETED] }) {
        nodes {
          id
          databaseId
          orderNumber
          status
          date
          total
          paymentState
          fulfillmentSummary
        }
      }
    }
    myAccountStats {
      successfulOrdersCount
      openTicketsCount
    }
    myTickets(first: 3) {
      nodes {
        id
        databaseId
        title
        date
        ticketStatus
      }
    }
    myReviews(first: 0) {
      totalCount
    }
  }
`;


export const CREATE_ORDER_MUTATION = `
  mutation CreateStoreOrder(
    $lineItems: [LineItemInput]
    $billing: CustomerAddressInput
    $customerNote: String
  ) {
    createOrder(
      input: {
        lineItems: $lineItems
        billing: $billing
        customerNote: $customerNote
        isPaid: false
      }
    ) {
      order {
        id
        databaseId
        orderKey
        orderNumber
        total
        status
        paymentUrl
      }
    }
  }
`;

export const SUBMIT_CUSTOMER_ORDER_MUTATION = `
  mutation SubmitCustomerOrder($lineItems: [BtlOrderLineItemInput]!, $customerNote: String, $idempotencyKey: String) {
    submitCustomerOrder(input: { lineItems: $lineItems, customerNote: $customerNote, idempotencyKey: $idempotencyKey }) {
      order {
        databaseId
        orderKey
        orderNumber
        total
        status
        paymentUrl
      }
    }
  }
`;

export const UPDATE_AVATAR_MUTATION = `
  mutation UpdateUserAvatar($avatarUrl: String!) {
    updateUserAvatar(input: { avatarUrl: $avatarUrl }) {
      success
      avatarUrl
    }
  }
`;

export const UPDATE_PROFILE_MUTATION = `
  mutation UpdateCustomerProfile($displayName: String, $email: String) {
    updateCustomerProfile(input: { displayName: $displayName, email: $email }) {
      success
      name
      email
    }
  }
`;

export const CUSTOMER_ORDERS_LIGHT_QUERY = `
  query GetCustomerOrdersLight {
    customer {
      orders(first: 30) {
        nodes { databaseId orderNumber date }
      }
    }
  }
`;

export const CREATE_SUPPORT_TICKET_MUTATION = `
  mutation SubmitSupportTicket($title: String!, $content: String!, $linkedOrderId: Int) {
    submitSupportTicket(input: { title: $title, content: $content, linkedOrderId: $linkedOrderId }) {
      ticketId
    }
  }
`;


export const REGISTER_SESSION_MUTATION = `
  mutation RegisterSession($sessionId: String!, $deviceLabel: String, $ipAddress: String, $userAgent: String) {
    registerSession(input: { sessionId: $sessionId, deviceLabel: $deviceLabel, ipAddress: $ipAddress, userAgent: $userAgent }) {
      success
      isStaff
    }
  }
`;

export const TOUCH_SESSION_MUTATION = `
  mutation TouchSession($sessionId: String!) {
    touchSession(input: { sessionId: $sessionId }) {
      success
    }
  }
`;

export const REVOKE_SESSION_MUTATION = `
  mutation RevokeSession($sessionId: String!) {
    revokeSession(input: { sessionId: $sessionId }) {
      success
    }
  }
`;

export const GET_SESSIONS_QUERY = `
  query GetMySessions {
    viewer {
      sessions {
        sessionId
        deviceLabel
        ipAddress
        lastActive
        createdAt
      }
    }
  }
`;

export const REFRESH_TOKEN_MUTATION = `
  mutation RefreshToken($refreshToken: String!) {
    refreshJwtAuthToken(input: { jwtRefreshToken: $refreshToken }) {
      authToken
    }
  }
`;

export const REVALIDATE_CUSTOMER_CART_MUTATION = `
  mutation RevalidateCustomerCart($lineItems: [BtlOrderLineItemInput]!) {
    revalidateCustomerCart(input: { lineItems: $lineItems }) {
      result {
        valid
        changed
        code
        message
        items {
          index
          productId
          variationId
          quantity
          deliveryMethod
          unitPrice
          regularPrice
          availableQuantity
          status
          message
        }
      }
    }
  }
`;

export const MY_REVIEWS_QUERY = `
  query GetMyReviews($after: String) {
    myReviews(first: 10, after: $after) {
      pageInfo { hasNextPage endCursor }
      totalCount
      nodes {
        databaseId
        content
        rating
        date
        approved
        productId
        productName
        productSlug
        replies { content date authorName }
      }
    }
  }
`;

export const DELETE_MY_REVIEW_MUTATION = `
  mutation DeleteMyReview($reviewId: Int!) {
    deleteMyReview(input: { reviewId: $reviewId }) {
      success
    }
  }
`;

export const EDIT_MY_REVIEW_MUTATION = `
  mutation EditMyReview($reviewId: Int!, $content: String!, $rating: Int!) {
    editMyReview(input: { reviewId: $reviewId, content: $content, rating: $rating }) {
      success
    }
  }
`;
export const REQUEST_PHONE_OTP_MUTATION = `
  mutation RequestPhoneOtp($phone: String!) {
    requestPhoneOtp(input: { phone: $phone }) {
      success
      cooldownSeconds
    }
  }
`;

export const VERIFY_PHONE_OTP_MUTATION = `
  mutation VerifyPhoneOtp($phone: String!, $code: String!, $displayName: String, $email: String) {
    verifyPhoneOtp(input: { phone: $phone, code: $code, displayName: $displayName, email: $email }) {
      authToken
      refreshToken
      isNewUser
      requiresProfile
      requiresAdminTotp
      requiresAdminTotpSetup
      pendingTicket
    }
  }
`;

export const REQUEST_ADMIN_TOTP_SETUP_MUTATION = `
  mutation RequestAdminTotpSetup($pendingTicket: String!) {
    requestAdminTotpSetup(input: { pendingTicket: $pendingTicket }) {
      secret
      otpauthUrl
    }
  }
`;

export const CONFIRM_ADMIN_TOTP_SETUP_MUTATION = `
  mutation ConfirmAdminTotpSetup($pendingTicket: String!, $code: String!) {
    confirmAdminTotpSetup(input: { pendingTicket: $pendingTicket, code: $code }) {
      authToken
      refreshToken
      recoveryCodes
    }
  }
`;

export const VERIFY_ADMIN_TOTP_MUTATION = `
  mutation VerifyAdminTotp($pendingTicket: String!, $code: String!) {
    verifyAdminTotp(input: { pendingTicket: $pendingTicket, code: $code }) {
      authToken
      refreshToken
    }
  }
`;
export const LOGIN_WITH_USERNAME_PASSWORD_MUTATION = `
  mutation LoginWithUsernamePassword($username: String!, $password: String!) {
    loginWithUsernamePassword(input: { username: $username, password: $password }) {
      requiresAdminTotp
      requiresAdminTotpSetup
      pendingTicket
    }
  }
`;

export const LOGIN_WITH_PASSWORD_MUTATION = `
  mutation LoginWithPassword($identifier: String!, $password: String!) {
    loginWithPassword(input: { identifier: $identifier, password: $password }) {
      authToken
      refreshToken
      requiresAdminTotp
      requiresAdminTotpSetup
      pendingTicket
    }
  }
`;

export const REQUEST_PASSWORD_RESET_MUTATION = `
  mutation RequestPasswordReset($identifier: String!) {
    requestPasswordReset(input: { identifier: $identifier }) {
      success
      channel
      cooldownSeconds
    }
  }
`;

export const RESET_PASSWORD_MUTATION = `
  mutation ResetPassword($identifier: String!, $code: String!, $newPassword: String!) {
    resetPassword(input: { identifier: $identifier, code: $code, newPassword: $newPassword }) {
      success
      authToken
      refreshToken
      requiresLogin
    }
  }
`;

export const SET_PASSWORD_MUTATION = `
  mutation SetPassword($currentPassword: String, $newPassword: String!, $sessionId: String) {
    setPassword(input: { currentPassword: $currentPassword, newPassword: $newPassword, sessionId: $sessionId }) {
      success
    }
  }
`;

export const REQUEST_ADMIN_SMS_OTP_MUTATION = `
  mutation RequestAdminSmsOtp($pendingTicket: String!, $phone: String) {
    requestAdminSmsOtp(input: { pendingTicket: $pendingTicket, phone: $phone }) {
      success
      maskedPhone
      requiresPhoneInput
      cooldownSeconds
    }
  }
`;

export const VERIFY_ADMIN_SMS_OTP_MUTATION = `
  mutation VerifyAdminSmsOtp($pendingTicket: String!, $code: String!) {
    verifyAdminSmsOtp(input: { pendingTicket: $pendingTicket, code: $code }) {
      authToken
      refreshToken
    }
  }
`;
export const REVOKE_CURRENT_SESSION_MUTATION = `
  mutation RevokeCurrentSession {
    revokeCurrentSession { success }
  }
`;
export const RETRY_ORDER_PAYMENT_MUTATION = `
  mutation RetryOrderPayment($orderId: Int!) {
    retryOrderPayment(input: { orderId: $orderId }) {
      success
      mode
      paymentUrl
      status
    }
  }
`;

export const CANCEL_MY_ORDER_MUTATION = `
  mutation CancelMyOrder($orderId: Int!) {
    cancelMyOrder(input: { orderId: $orderId }) {
      success
      status
    }
  }
`;